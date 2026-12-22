package app.nihongo.study.nativeapp

import android.app.Activity
import android.content.Intent
import android.speech.RecognizerIntent
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.sp

/** 🎤: speak Japanese with the phone's own speech recognizer; shows nothing on phones without one. */
@Composable
internal fun MicButton(onText: (String) -> Unit) {
    val context = LocalContext.current
    val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
        .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
        .putExtra(RecognizerIntent.EXTRA_LANGUAGE, "ja-JP")
        .putExtra(RecognizerIntent.EXTRA_PROMPT, "Nói tiếng Nhật…")
    // No recognizer on the phone (or no activity, as in previews): no button.
    if (intent.resolveActivity(context.packageManager) == null || androidx.activity.compose.LocalActivityResultRegistryOwner.current == null) return
    val launch = rememberLauncherForActivityResult(ActivityResultContracts.StartActivityForResult()) { r ->
        if (r.resultCode == Activity.RESULT_OK) r.data?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)?.firstOrNull()?.let(onText)
    }
    TextButton({ runCatching { launch.launch(intent) } }) { Text("🎤", fontSize = 20.sp) }
}
