package org.khelsetu.athlete

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.*
import java.io.File

@Composable
fun ImportClip(receive:(Capture)->Unit, record:()->Unit){
    val c=LocalContext.current
    val scope=rememberCoroutineScope()
    var busy by remember { mutableStateOf(false) }
    var message by remember { mutableStateOf("") }
    val picker=rememberLauncherForActivityResult(ActivityResultContracts.GetContent()){uri->
        if(uri!=null)scope.launch {
            busy=true
            message="Checking the first 6 seconds…"
            try {
                val capture=withContext(Dispatchers.IO){
                    val tmp=File.createTempFile("jump-import",".mp4",c.cacheDir)
                    try {
                        c.contentResolver.openInputStream(uri)!!.use { src ->
                            tmp.outputStream().use { out ->
                                val block=ByteArray(65536)
                                var size=0
                                while(true){
                                    ensureActive()
                                    val n=src.read(block)
                                    if(n<0)break
                                    size+=n
                                    require(size<=80*1024*1024){"Select a clip smaller than 80 MB."}
                                    out.write(block,0,n)
                                }
                            }
                        }
                        Motion.analyse(c,tmp)
                    } finally {tmp.delete()}
                }
                receive(capture)
                message=""
            } catch(e:Exception){message=e.message ?: "Choose a short video and retry."}
            catch(_:LinkageError){message="Pose processing unavailable on this device."}
            finally {busy=false}
        }
    }
    Row(horizontalArrangement=Arrangement.spacedBy(10.dp)){
        OutlinedButton(enabled=!busy,onClick=record){Text("Record")}
        OutlinedButton(enabled=!busy,onClick={picker.launch("video/*")}){Text("Import video")}
    }
    if(message.isNotBlank()) Text(message,color=Teal)
}
