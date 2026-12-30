package org.khelsetu.athlete

import android.graphics.Bitmap
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import com.google.mediapipe.framework.image.BitmapImageBuilder
import com.google.mediapipe.tasks.core.BaseOptions
import com.google.mediapipe.tasks.vision.core.RunningMode
import com.google.mediapipe.tasks.vision.poselandmarker.PoseLandmarker
import org.junit.Test
import org.junit.Assert.assertTrue
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class PoseRuntimeTest {
    @Test fun bundledModelRejectsEmptyFrame() {
        val context = InstrumentationRegistry.getInstrumentation().targetContext
        val config = PoseLandmarker.PoseLandmarkerOptions.builder()
            .setBaseOptions(BaseOptions.builder().setModelAssetPath("pose.task").build())
            .setRunningMode(RunningMode.VIDEO).build()
        val frame = BitmapImageBuilder(Bitmap.createBitmap(320, 240, Bitmap.Config.ARGB_8888)).build()
        try {
            PoseLandmarker.createFromOptions(context, config).use { model ->
                assertTrue(model.detectForVideo(frame, 0L).landmarks().isEmpty())
            }
        } finally {
            frame.close()
        }
    }
}
