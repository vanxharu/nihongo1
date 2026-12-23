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

/** Opens the phone's Japanese speech recognizer; null when the phone has none (or in previews). onCancel: closed without speech. */
@Composable
internal fun rememberVoiceInput(onCancel: () -> Unit = {}, onText: (String) -> Unit): (() -> Unit)? {
    val context = LocalContext.current
    val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
        .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
        .putExtra(RecognizerIntent.EXTRA_LANGUAGE, "ja-JP")
        .putExtra(RecognizerIntent.EXTRA_PROMPT, "Nói tiếng Nhật…")
    if (intent.resolveActivity(context.packageManager) == null || androidx.activity.compose.LocalActivityResultRegistryOwner.current == null) return null
    val launch = rememberLauncherForActivityResult(ActivityResultContracts.StartActivityForResult()) { r ->
        val text = r.data?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)?.firstOrNull()?.trim()
        if (r.resultCode == Activity.RESULT_OK && !text.isNullOrEmpty()) onText(text) else onCancel()
    }
    return { runCatching { launch.launch(intent) }.onFailure { onCancel() } }
}

/** 🎤: speak Japanese with the phone's own speech recognizer; shows nothing on phones without one. */
@Composable
internal fun MicButton(onText: (String) -> Unit) {
    val listen = rememberVoiceInput(onText = onText) ?: return
    TextButton({ listen() }) { Text("🎤", fontSize = 20.sp, modifier = androidx.compose.ui.Modifier.a11y("Nói bằng giọng")) }
}
