package org.khelsetu.athlete

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.PermissionController
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.StepsRecord
import androidx.health.connect.client.request.AggregateRequest
import androidx.health.connect.client.time.TimeRangeFilter
import java.time.LocalDate
import java.time.ZoneId
import java.time.Instant
import kotlinx.coroutines.launch

class DataUseActivity: ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            Surface(Modifier.fillMaxSize()) {
                Column(Modifier.safeDrawingPadding().padding(24.dp),verticalArrangement=Arrangement.spacedBy(16.dp)){
                    Text("KhelSetu and your data",style=MaterialTheme.typography.headlineSmall)
                    Text("With permission, KhelSetu displays today's total steps from Health Connect on this phone. It does not save or upload the count. Revoke access at any time in Health Connect settings.")
                    Text("Mood and effort stay in app storage. Clear them under Wellbeing. Only use these features on your own device.")
                    Text("When you submit an attempt, the selected coach receives your name, measurement and any attached motion data through the coaching server. Contact your pilot administrator to delete submissions.")
                    Button(onClick={finish()}){Text("Close")}
                }
            }
        }
    }
}

@Composable
fun StepsPanel(){
    val context=LocalContext.current
    val scope=rememberCoroutineScope()
    val ready=remember { HealthConnectClient.getSdkStatus(context)==HealthConnectClient.SDK_AVAILABLE }
    val permission=HealthPermission.getReadPermission(StepsRecord::class)
    var summary by remember { mutableStateOf("Read today's total on your personal device. No steps are uploaded.") }
    fun read(){
        scope.launch {
            summary=try {
                val start=LocalDate.now().atStartOfDay(ZoneId.systemDefault()).toInstant()
                val result=HealthConnectClient.getOrCreate(context).aggregate(
                    AggregateRequest(setOf(StepsRecord.COUNT_TOTAL),TimeRangeFilter.between(start,Instant.now())))
                result[StepsRecord.COUNT_TOTAL]?.let { "$it steps today" } ?: "No step data available today."
            } catch(_:Exception){ "Steps unavailable. Check data sharing in Health Connect." }
        }
    }
    val launcher=rememberLauncherForActivityResult(PermissionController.createRequestPermissionResultContract()){
        if(permission in it) read() else summary="Permission not granted. You can skip this."
    }
    Panel {
        Text("Health Connect",color=Teal)
        Text(if(ready)summary else "Health Connect unavailable on this device.")
        if(ready) OutlinedButton(onClick={
            scope.launch {
                try {
                    if(permission in HealthConnectClient.getOrCreate(context).permissionController.getGrantedPermissions())read()
                    else launcher.launch(setOf(permission))
                } catch(_:Exception){summary="Could not connect to Health Connect."}
            }
        }){Text("Read steps")}
    }
}
