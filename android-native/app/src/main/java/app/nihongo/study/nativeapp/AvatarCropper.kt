package app.nihongo.study.nativeapp

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import android.util.Base64
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import java.io.ByteArrayOutputStream
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

private const val V = 240 // viewport (dp), as the web's AvatarCropper
private const val N = 192 // exported square (px)

/** Reads a picked photo at most ~1024 px on its short side, so a phone camera picture does not exhaust memory. */
fun loadPicked(context: Context, uri: Uri): Bitmap? = runCatching {
    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    context.contentResolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, bounds) }
    var sample = 1
    while (min(bounds.outWidth, bounds.outHeight) / (sample * 2) >= 1024) sample *= 2
    context.contentResolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, BitmapFactory.Options().apply { inSampleSize = sample }) }
}.getOrNull()

/** The web's crop maths: the image covers the viewport at zoom 1; pos is the centre offset in viewport units. */
fun cropAvatar(src: Bitmap, zoom: Float, x: Float, y: Float): String {
    val s = V / min(src.width, src.height).toFloat() * zoom
    val k = N / V.toFloat()
    val out = Bitmap.createBitmap(N, N, Bitmap.Config.ARGB_8888)
    val w = src.width * s * k; val h = src.height * s * k
    val l = N / 2 + x * k - w / 2; val t = N / 2 + y * k - h / 2
    android.graphics.Canvas(out).apply { drawColor(android.graphics.Color.BLACK); drawBitmap(src, null, android.graphics.RectF(l, t, l + w, t + h), android.graphics.Paint(android.graphics.Paint.FILTER_BITMAP_FLAG)) }
    val bytes = ByteArrayOutputStream().also { out.compress(Bitmap.CompressFormat.JPEG, 85, it) }.toByteArray()
    return "data:image/jpeg;base64," + Base64.encodeToString(bytes, Base64.NO_WRAP)
}

/** Cắt ảnh đại diện: drag to place, slider to zoom (web AvatarCropper). */
@Composable
fun AvatarCropper(src: Bitmap, onDone: (String) -> Unit, onCancel: () -> Unit) {
    var zoom by remember { mutableFloatStateOf(1f) }
    var pos by remember { mutableStateOf(0f to 0f) }
    val s = V / min(src.width, src.height).toFloat() * zoom
    fun clamp(p: Pair<Float, Float>, sc: Float = s): Pair<Float, Float> {
        val mx = (src.width * sc - V) / 2; val my = (src.height * sc - V) / 2
        return max(-mx, min(mx, p.first)) to max(-my, min(my, p.second))
    }
    val density = LocalDensity.current.density
    val image = remember(src) { src.asImageBitmap() }
    Dialog(onCancel) {
        Column(Modifier.background(Poko.card, RoundedCornerShape(16.dp)).padding(16.dp).a11y("Cắt ảnh đại diện"),
            verticalArrangement = Arrangement.spacedBy(12.dp), horizontalAlignment = Alignment.CenterHorizontally) {
            Box(Modifier.size(V.dp).clip(CircleShape).background(Color.Black).pointerInput(src) {
                detectDragGestures { c, d -> c.consume(); pos = clamp(pos.first + d.x / density to pos.second + d.y / density) }
            }) {
                val w = src.width * s; val h = src.height * s
                Image(image, null, contentScale = ContentScale.FillBounds, modifier = Modifier.requiredSize(w.dp, h.dp)
                    // requiredSize past the viewport is centred, so only the drag offset remains.
                    .offset { IntOffset((pos.first * density).roundToInt(), (pos.second * density).roundToInt()) })
            }
            Slider(zoom, { zoom = it; pos = clamp(pos, V / min(src.width, src.height).toFloat() * it) }, valueRange = 1f..3f,
                modifier = Modifier.fillMaxWidth().a11y("Phóng to"))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedButton(onCancel, Modifier.weight(1f)) { Text("Hủy", fontWeight = FontWeight.Bold, fontSize = 13.sp) }
                Button({ onDone(cropAvatar(src, zoom, pos.first, pos.second)) }, Modifier.weight(1f),
                    colors = ButtonDefaults.buttonColors(containerColor = Poko.brand, contentColor = Poko.onBrand)) { Text("Dùng ảnh này", fontWeight = FontWeight.Black, fontSize = 13.sp) }
            }
        }
    }
}
