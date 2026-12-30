package org.khelsetu.athlete

import android.Manifest
import android.content.pm.PackageManager
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.camera.core.CameraSelector
import androidx.camera.core.Preview
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.video.*
import androidx.camera.view.PreviewView
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import androidx.lifecycle.compose.LocalLifecycleOwner
import java.io.File
import kotlinx.coroutines.*

@Composable
fun RecorderView(onReady: (Capture)->Unit, back: ()->Unit) {
    val c=LocalContext.current
    val owner=LocalLifecycleOwner.current
    val scope=rememberCoroutineScope()
    val executor=ContextCompat.getMainExecutor(c)
    var granted by remember { mutableStateOf(ContextCompat.checkSelfPermission(c,Manifest.permission.CAMERA)==PackageManager.PERMISSION_GRANTED) }
    val ask=rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted=it }
    var status by remember { mutableStateOf("Place the phone side-on. Keep your feet and hands in frame.") }
    var active by remember { mutableStateOf(false) }
    var recorder by remember { mutableStateOf<Recorder?>(null) }
    var recording by remember { mutableStateOf<Recording?>(null) }
    var provider by remember { mutableStateOf<ProcessCameraProvider?>(null) }
    DisposableEffect(Unit) { onDispose { recording?.close();provider?.unbindAll() } }
    Text("Standing broad jump",style=MaterialTheme.typography.titleLarge)
    Text(status)
    if(!granted) Button(onClick={ ask.launch(Manifest.permission.CAMERA) }) { Text("Allow camera") }
    else {
        AndroidView(modifier=Modifier.fillMaxWidth().height(300.dp),factory={ context ->
            val view=PreviewView(context)
            view.scaleType=PreviewView.ScaleType.FIT_CENTER
            val task=ProcessCameraProvider.getInstance(context)
            task.addListener({
                if(scope.isActive) try {
                    val camera=task.get()
                    provider=camera
                    val preview=Preview.Builder().build().apply { setSurfaceProvider(view.surfaceProvider) }
                    val rec=Recorder.Builder().setQualitySelector(QualitySelector.from(Quality.SD,
                        FallbackStrategy.higherQualityOrLowerThan(Quality.SD))).build()
                    camera.bindToLifecycle(owner,CameraSelector.DEFAULT_BACK_CAMERA,preview,VideoCapture.withOutput(rec))
                    recorder=rec
                } catch(e: Exception){ status="Camera unavailable. You can still submit a tape reading." }
            },executor)
            view
        })
        Button(enabled=!active && recorder!=null,onClick={
            val file=File.createTempFile("jump",".mp4",c.cacheDir)
            val out=FileOutputOptions.Builder(file).setDurationLimitMillis(6000).build()
            active=true
            status="Recording for 6 seconds…"
            try {
                recording=recorder!!.prepareRecording(c,out).start(executor) { event ->
                    if(event is VideoRecordEvent.Finalize) {
                        if(!scope.isActive) file.delete()
                        else scope.launch {
                            try {
                                if(event.hasError() && event.error!=VideoRecordEvent.Finalize.ERROR_DURATION_LIMIT_REACHED)
                                    error("Recording interrupted. Retry.")
                                status="Finding body landmarks on this device…"
                                val result=withContext(Dispatchers.Default){ Motion.analyse(c,file) }
                                onReady(result)
                            } catch(e: Exception){status=e.message ?: "Unable to read video"}
                            catch(e: LinkageError){status="Pose model unavailable on this device."}
                            finally{file.delete();active=false}
                        }
                    }
                }
            } catch(e: Exception){active=false;status="Camera failed. Try again.";file.delete()}
        }){Text(if(active)"Working…" else "Record 6 seconds")}
    }
    TextButton(onClick=back){Text("Back to jump")}
}

