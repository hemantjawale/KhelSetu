package org.khelsetu.athlete

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import java.util.UUID
import kotlinx.coroutines.launch
import org.json.JSONArray
import org.json.JSONObject

val Pine = Color(0xFF103C37)
val Leaf = Color(0xFFCEF589)
val Mist = Color(0xFFF3F7F5)
val Teal = Color(0xFF00765B)
fun JSONArray.items() = List(length()){getJSONObject(it)}
fun JSONObject.attempts() = getJSONArray("attempts").items()
fun JSONObject.state(): String {
    val review=attempts().last().optJSONObject("review") ?: return "In review"
    if(review.getBoolean("retry")) return "Retake"
    return if(attempts().count { it.optJSONObject("review")?.optBoolean("retry")==false }>=2) "Complete" else "Follow-up"
}

class MainActivity: ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            MaterialTheme(colorScheme=lightColorScheme(primary=Teal,onPrimary=Color.White,background=Mist,
                secondaryContainer=Leaf,onSecondaryContainer=Pine,surface=Color.White,onSurface=Pine,onBackground=Pine)) {
                Surface(Modifier.fillMaxSize(),color=Mist) { App() }
            }
        }
    }
    @Composable
    fun App() {
        val prefs=remember { Store.prefs(applicationContext) }
        val scope=rememberCoroutineScope()
        var token by remember { mutableStateOf(prefs.getString("token","") ?: "") }
        var owner by remember { mutableStateOf(prefs.getString("owner","") ?: "") }
        fun cached()=prefs.getString("dashboard:$owner",null)?.let { JSONObject(it) }
        var dashboard by remember { mutableStateOf(cached()) }
        var message by remember { mutableStateOf("") }
        var busy by remember { mutableStateOf(false) }
        var email by remember { mutableStateOf("") }
        var password by remember { mutableStateOf("") }
        fun connect(signIn: Boolean=false,demo: Boolean=false) {
            if(busy) return
            scope.launch {
                busy=true
                message=""
                try {
                    val key=when {
                        demo -> "asha"
                        signIn -> request("",JSONObject().put("type","login").put("email",email)
                            .put("password",password).toString()).getString("token")
                        else -> token
                    }
                    val remote=request(key)
                    val profile=remote.getJSONObject("profile")
                    if(profile.getString("role")!="athlete") error("Coaches use the web dashboard.")
                    owner=profile.getString("id")
                    token=key
                    password=""
                    prefs.edit().putString("owner",owner).putString("token",token)
                        .putString("dashboard:$owner",remote.toString()).apply()
                    dashboard=remote
                    Store.sync(applicationContext,owner)
                } catch(e: Exception) {
                    message=when(e) {
                        is Rejected -> e.message ?: "Check your account."
                        is java.io.IOException -> if(dashboard!=null) "Offline · using saved data" else "Cannot reach KhelSetu. Check the server and connection."
                        else -> e.message ?: "Could not load account"
                    }
                } finally { busy=false }
            }
        }
        LaunchedEffect(Unit) { if(token.isNotEmpty()) connect() }
        val data=dashboard
        Column(Modifier.fillMaxSize().safeDrawingPadding().imePadding().padding(horizontal=20.dp)) {
            Row(Modifier.fillMaxWidth().padding(vertical=12.dp), verticalAlignment=Alignment.CenterVertically) {
                Text("KhelSetu", fontWeight=FontWeight.Black,fontSize=25.sp,color=Pine,modifier=Modifier.weight(1f))
                if(data!=null) {
                    TextButton(enabled=!busy,onClick={ connect() }){Text("Refresh")}
                    TextButton(enabled=!busy,onClick={
                        prefs.edit().remove("owner").remove("token").remove("dashboard:$owner").apply()
                        dashboard=null
                        token=""
                        owner=""
                        message=""
                    }){Text("Sign out")}
                }
            }
            if(busy) LinearProgressIndicator(Modifier.fillMaxWidth())
            if(message.isNotEmpty()) Text(message,color=Color(0xFF9B441E),modifier=Modifier.padding(vertical=6.dp))
            if(data==null){
                Column(Modifier.verticalScroll(rememberScrollState()),verticalArrangement=Arrangement.spacedBy(16.dp)) {
                    Hero("One Nation.\nOne Athlete.","Record a jump offline. Get feedback from a coach and return for a second review.")
                    Text("Athlete sign in",fontSize=21.sp,fontWeight=FontWeight.Bold)
                    OutlinedTextField(email,{ email=it },label={Text("Email")},singleLine=true,modifier=Modifier.fillMaxWidth())
                    OutlinedTextField(password,{ password=it },label={Text("Password")},singleLine=true,
                        visualTransformation=PasswordVisualTransformation(),modifier=Modifier.fillMaxWidth())
                    Button(enabled=!busy&&email.isNotBlank()&&password.isNotEmpty(),onClick={connect(signIn=true)},modifier=Modifier.fillMaxWidth()){Text("Sign in")}
                    if(BuildConfig.DEBUG) OutlinedButton(onClick={connect(demo=true)},enabled=!busy,modifier=Modifier.fillMaxWidth()){Text("Try the demo as Asha")}
                }
            } else key(owner) {
                Athlete(owner,data) { dashboard=cached() }
            }
        }
    }

    @Composable
    fun Athlete(owner: String,data: JSONObject, refreshCache: ()->Unit) {
        val dao=remember { Store.queue(applicationContext) }
        val flow=remember(owner){ dao.observe(owner) }
        val drafts by flow.collectAsState(emptyList())
        val scope=rememberCoroutineScope()
        val jobs=data.getJSONArray("jobs").items()
        val coaches=data.getJSONArray("coaches").items()
        val attempts=jobs.flatMap{it.attempts()}
        val best=attempts.maxOfOrNull { it.getInt("distance") }
        val credits=data.getInt("credits")-drafts.count { !JSONObject(it.body).has("job") }
        var screen by remember { mutableStateOf("Home") }
        var coach by remember { mutableStateOf("") }
        var job by remember { mutableStateOf("") }
        var distance by remember { mutableStateOf("") }
        var capture by remember { mutableStateOf<Capture?>(null) }
        var consent by remember { mutableStateOf(false) }
        var saving by remember { mutableStateOf(false) }
        var info by remember { mutableStateOf("") }
        fun log(target: JSONObject?=null){
            coach=target?.getString("coach") ?: coaches.firstOrNull()?.getString("id").orEmpty()
            job=target?.getString("id").orEmpty()
            distance=""
            capture=null
            consent=false
            screen="Log"
        }
        fun back(){screen=if(screen=="Camera") "Log" else "Home"}
        BackHandler(screen!="Home"){back()}
        LaunchedEffect(drafts) {refreshCache()}
        val scroll=rememberScrollState()
        LaunchedEffect(screen) {scroll.scrollTo(0)}
        if(screen!="Log" && screen!="Camera") Row(horizontalArrangement=Arrangement.spacedBy(8.dp)){
            listOf("Home","Reviews","Wellbeing").forEach { title ->
                FilterChip(selected=screen==title,onClick={ screen=title },label={Text(title)})
            }
        }
        Column(Modifier.fillMaxWidth().verticalScroll(scroll).padding(vertical=12.dp),
            verticalArrangement=Arrangement.spacedBy(14.dp)) {
            when(screen) {
                "Home" -> {
                    val p=data.getJSONObject("profile")
                    Hero("Hello, "+p.getString("name").substringBefore(" "),"Standing broad jump · "+p.getString("location")) {
                        Button(onClick={log()},colors=ButtonDefaults.buttonColors(containerColor=Leaf,contentColor=Pine),
                            enabled=credits>0 && coaches.isNotEmpty()){Text("+   Log a jump")}
                    }
                    Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.spacedBy(10.dp)) {
                        listOf("Best (cm)" to (best?.toString()?:"—"),"Jumps" to attempts.size.toString(),
                            "Credits" to credits.coerceAtLeast(0).toString()).forEach { (label,value) ->
                            Panel(Modifier.weight(1f)) { Text(label,fontSize=13.sp);Text(value,fontSize=24.sp,fontWeight=FontWeight.Bold) }
                        }
                    }
                    if(info.isNotEmpty()) Text(info,color=Teal)
                    if(data.optBoolean("demo")) Text("Demo account · simulated coaching credits",fontSize=12.sp)
                    drafts.forEach { draft ->
                        Panel {
                            Text("Queued · "+JSONObject(draft.body).getInt("distance")+" cm",fontWeight=FontWeight.Bold)
                            Text(draft.problem.ifEmpty { "Saved on this phone. Sync resumes when connected." })
                            Row {
                                TextButton(onClick={scope.launch {dao.flag(draft.id,""); Store.sync(applicationContext,owner)}}){Text("Retry")}
                                if(draft.problem.isNotEmpty()) TextButton(onClick={scope.launch {dao.remove(draft.id)}}){Text("Discard")}
                            }
                        }
                    }
                    Text("Latest review",fontWeight=FontWeight.Bold,fontSize=20.sp)
                    if(jobs.isEmpty()) Text("Submit a jump to start your first review.")
                }
                "Camera" -> RecorderView({capture=it;screen="Log"},{back()})
                "Wellbeing" -> Wellbeing(owner)
                "Log" -> {
                    Text("Standing broad jump",fontWeight=FontWeight.Bold,fontSize=23.sp)
                    Text(if(job.isEmpty())"One credit includes your follow-up." else "Included in your existing review.")
                    OutlinedTextField(distance,{distance=it.filter { ch->ch.isDigit() }.take(3)},
                        keyboardOptions=KeyboardOptions(keyboardType=KeyboardType.Number),singleLine=true,
                        label={Text("Tape distance in cm (1–500)")},modifier=Modifier.fillMaxWidth())
                    Text("Coach",fontWeight=FontWeight.Bold)
                    coaches.filter { job.isEmpty()||it.getString("id")==coach }.forEach { item ->
                        val id=item.getString("id")
                        Row(verticalAlignment=Alignment.CenterVertically){
                            RadioButton(selected=coach==id,onClick={coach=id})
                            Column{Text(item.getString("name"),fontWeight=FontWeight.Bold);Text(item.getString("languages"),fontSize=13.sp)}
                        }
                    }
                    Text("Optional motion replay",fontWeight=FontWeight.Bold)
                    Text(capture?.message ?: "Only motion points are shared. Original videos stay on this device.")
                    ImportClip({capture=it},{screen="Camera"})
                    if(capture!=null) TextButton(onClick={capture=null}){Text("Remove replay")}
                    Row(verticalAlignment=Alignment.CenterVertically){
                        Checkbox(checked=consent,onCheckedChange={consent=it})
                        Text("Share this attempt with my chosen coach.")
                    }
                    Button(enabled=!saving&&consent&&coach.isNotEmpty()&&(distance.toIntOrNull()?:0) in 1..500,
                        modifier=Modifier.fillMaxWidth(),onClick={
                            saving=true
                            val id=UUID.randomUUID().toString()
                            val body=JSONObject().put("type","submit").put("id",id).put("distance",distance.toInt())
                                .put("coach",coach).put("consent",true)
                            if(job.isNotEmpty())body.put("job",job)
                            capture?.let{body.put("packet",it.packet)}
                            scope.launch {
                                dao.put(Draft(id,owner,body.toString()))
                                Store.sync(applicationContext,owner)
                                saving=false
                                info="Saved on device · see Reviews after sync"
                                screen="Home"
                            }
                        }){Text("Save and sync")}
                    TextButton(onClick={back()}){Text("Cancel")}
                }
            }
            if(screen=="Home"||screen=="Reviews"){
                val shown=if(screen=="Home") jobs.take(1) else jobs
                if(screen=="Reviews"&&jobs.isEmpty())Text("No reviews yet.")
                shown.forEach { j ->
                    val state=j.state()
                    Panel {
                        Text(state,color=Teal,fontWeight=FontWeight.Bold)
                        Text(coaches.find{ it.getString("id")==j.getString("coach") }?.getString("name") ?: "Coach",
                            fontSize=18.sp,fontWeight=FontWeight.Bold)
                        for(a in j.attempts().reversed()){
                            HorizontalDivider()
                            Text(a.getString("created").take(10)+"    ·    "+a.getInt("distance")+" cm")
                            a.optJSONObject("review")?.let { Text(it.getString("note")) }
                        }
                        if(state=="Retake"||state=="Follow-up") Button(onClick={log(j)},
                            enabled=drafts.none { JSONObject(it.body).optString("job")==j.getString("id") }){Text("Log "+state.lowercase())}
                    }
                }
            }
        }
    }
}
@Composable
fun Hero(title: String, detail: String, content: @Composable ()->Unit={}) {
    Column(Modifier.fillMaxWidth().background(Pine,RoundedCornerShape(22.dp)).padding(23.dp),
        verticalArrangement=Arrangement.spacedBy(12.dp)) {
        Text("ATHLETICS    /    KHELSETU",fontSize=11.sp,color=Leaf,fontWeight=FontWeight.Bold)
        Text(title,fontWeight=FontWeight.ExtraBold,fontSize=30.sp,lineHeight=35.sp,color=Color.White)
        Text(detail,color=Color(0xFFDEEBE5))
        content()
    }
}
@Composable
fun Panel(modifier: Modifier=Modifier, content: @Composable ColumnScope.()->Unit) {
    Column(modifier.fillMaxWidth().background(Color.White,RoundedCornerShape(16.dp)).padding(16.dp),
        verticalArrangement=Arrangement.spacedBy(8.dp),content=content)
}
@Composable
fun Wellbeing(owner: String) {
    val context=androidx.compose.ui.platform.LocalContext.current
    val prefs=remember {context.getSharedPreferences("checkins",android.content.Context.MODE_PRIVATE)}
    val today=java.time.LocalDate.now().toString()
    var values by remember {mutableStateOf(JSONObject(prefs.getString(owner,"{}")!!))}
    val existing=values.optJSONObject(today)
    var mood by remember {mutableFloatStateOf(existing?.optInt("mood")?.toFloat() ?: 3f)}
    var effort by remember {mutableFloatStateOf(existing?.optInt("effort")?.toFloat() ?: 3f)}
    Text("Daily check-in",fontSize=23.sp,fontWeight=FontWeight.Bold)
    Text("Optional · on this phone only. Skip on shared devices. No entries are sent to coaches.")
    StepsPanel()
    Panel {
        Text("Mood · ${mood.toInt()}/5")
        Slider(value=mood,onValueChange={mood=it},steps=3,valueRange=1f..5f)
        Text("Training effort · ${effort.toInt()}/5")
        Slider(value=effort,onValueChange={effort=it},steps=3,valueRange=1f..5f)
        Button(onClick={
            values=JSONObject(values.toString()).put(today,JSONObject().put("mood",mood.toInt()).put("effort",effort.toInt()))
            prefs.edit().putString(owner,values.toString()).apply()
        }){Text("Save today")}
    }
    values.keys().asSequence().toList().sortedDescending().take(7).forEach {
        val entry=values.getJSONObject(it)
        Text("$it   ·   Mood ${entry.getInt("mood")}/5   ·   Effort ${entry.getInt("effort")}/5")
    }
    if(values.length()>0) TextButton(onClick={prefs.edit().remove(owner).apply();values=JSONObject()}){Text("Clear all check-ins")}
}
