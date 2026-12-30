package org.khelsetu.athlete

import android.content.Context
import android.graphics.Bitmap
import android.media.MediaMetadataRetriever
import android.util.Base64
import com.google.mediapipe.framework.image.BitmapImageBuilder
import com.google.mediapipe.tasks.core.BaseOptions
import com.google.mediapipe.tasks.vision.core.RunningMode
import com.google.mediapipe.tasks.vision.poselandmarker.PoseLandmarker
import java.io.File
import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.math.roundToInt
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.ensureActive

data class Joint(val x: Float,val y: Float,val visibility: Float)
data class Frame(val ms: Int,val points: List<Joint>)
data class Capture(val packet: String,val message: String)
object Motion {
    fun pack(width: Int,height: Int,frames: List<Frame>): ByteArray {
        require(width in 1..65535 && height in 1..65535 && frames.size in 1..225)
        val buffer=ByteBuffer.allocate(12+169*frames.size).order(ByteOrder.LITTLE_ENDIAN)
        buffer.put("ONOA".toByteArray()).put(1).put(15)
            .putShort(width.toShort()).putShort(height.toShort()).putShort(frames.size.toShort())
        var last=-1
        for(frame in frames) {
            require(frame.ms>last && frame.points.size==33)
            last=frame.ms
            buffer.putInt(frame.ms)
            for(p in frame.points) {
                if(p.x !in 0f..1f || p.y !in 0f..1f || p.visibility !in 0f..1f || p.visibility==0f) {
                    buffer.putInt(0).put(0)
                } else {
                    buffer.putShort((65535*p.x).roundToInt().toShort())
                        .putShort((65535*p.y).roundToInt().toShort())
                        .put((255*p.visibility).roundToInt().coerceAtLeast(1).toByte())
                }
            }
        }
        return buffer.array()
    }

    suspend fun analyse(context: Context, file: File): Capture {
        val frames=mutableListOf<Frame>()
        val missing=List(33){Joint(0f,0f,0f)}
        val config=PoseLandmarker.PoseLandmarkerOptions.builder()
            .setBaseOptions(BaseOptions.builder().setModelAssetPath("pose.task").build())
            .setRunningMode(RunningMode.VIDEO).build()
        var w=0
        var h=0
        val reader=MediaMetadataRetriever()
        try {
            reader.setDataSource(file.absolutePath)
            val duration=reader.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)!!.toInt().coerceAtMost(6000)
            PoseLandmarker.createFromOptions(context,config).use { model ->
                for(i in 0 until 90) {
                    currentCoroutineContext().ensureActive()
                    val ms=(i*1000f/15).roundToInt()
                    if(ms>=duration) break
                    val raw=reader.getScaledFrameAtTime(ms*1000L,MediaMetadataRetriever.OPTION_CLOSEST,720,720)
                    if(raw==null){ frames.add(Frame(ms,missing));continue }
                    val bmp=if(raw.config==Bitmap.Config.ARGB_8888) raw else raw.copy(Bitmap.Config.ARGB_8888,false)
                    w=bmp.width
                    h=bmp.height
                    val image=BitmapImageBuilder(bmp).build()
                    try {
                        val poses=model.detectForVideo(image,ms.toLong()).landmarks()
                        val points=poses.firstOrNull()?.map { Joint(it.x(),it.y(),it.visibility().orElse(0f)) }
                        frames.add(Frame(ms,points ?: missing))
                    } finally { image.close(); raw.recycle() }
                }
            }
        } finally { reader.release() }
        val visible=frames.count { f ->
            listOf(0,1).any { side -> listOf(11,15,27,31).all {
                val p=f.points[it+side]
                p.visibility>=.5f && p.x in 0f..1f && p.y in 0f..1f
            } }
        }
        if(visible<8 || visible<frames.size*.65) error("Too few visible joints. Keep your hands and feet in view and retry.")
        val bytes=pack(w,h,frames)
        return Capture(Base64.encodeToString(bytes,Base64.NO_WRAP),
            "$visible of ${frames.size} frames passed the visibility check · ${bytes.size} bytes")
    }
}
