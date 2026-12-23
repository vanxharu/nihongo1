package app.nihongo.study.nativeapp

import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.launch
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.size
import androidx.compose.ui.Alignment
import androidx.compose.ui.draw.clip

@Composable
fun LoginScreen(session: Session, onSignedIn: () -> Unit) {
    var id by remember { mutableStateOf("") }
    var pw by remember { mutableStateOf("") }
    // Sign-up shares the password field; the identifier field becomes the email.
    var signup by remember { mutableStateOf(false) }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    val scope = rememberCoroutineScope()
    val submit = {
        if (!busy) scope.launch {
            busy = true; error = null
            try { session.signIn(id, pw); onSignedIn() } catch (e: AuthException) { error = e.message } finally { busy = false }
        }
    }
    val context = androidx.compose.ui.platform.LocalContext.current
    val google = {
        if (!busy) scope.launch {
            busy = true; error = null
            try {
                val option = com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption.Builder(BuildConfig.GOOGLE_CLIENT_ID).build()
                val cred = androidx.credentials.CredentialManager.create(context)
                    .getCredential(context, androidx.credentials.GetCredentialRequest.Builder().addCredentialOption(option).build()).credential
                val idToken = com.google.android.libraries.identity.googleid.GoogleIdTokenCredential.createFrom(cred.data).idToken
                session.signInWithGoogle(idToken); onSignedIn()
            } catch (e: androidx.credentials.exceptions.GetCredentialCancellationException) {
                // The student closed the account picker.
            } catch (e: androidx.credentials.exceptions.GetCredentialException) {
                error = "Không mở được đăng nhập Google trên máy này. Hãy dùng mật khẩu."
            } catch (e: AuthException) { error = e.message } finally { busy = false }
        }
    }
    // Centred when it fits, scrolls when it does not (sign-up form, small screen, large text).
    androidx.compose.foundation.layout.BoxWithConstraints(Modifier.fillMaxSize().safeDrawingPadding().imePadding()) {
    Column(
        Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).heightIn(min = maxHeight).padding(16.dp),
        verticalArrangement = Arrangement.Center, horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        // Web AuthModal order: logo, tabs, Google, "hoặc dùng email", labelled fields, ink button.
        // Web: the dialog is at most 400px wide.
        Column(Modifier.widthIn(max = 400.dp).fillMaxWidth().clip(RoundedCornerShape(30.dp)).background(Poko.card).padding(20.dp), horizontalAlignment = Alignment.CenterHorizontally) {
            androidx.compose.foundation.Image(androidx.compose.ui.res.painterResource(R.drawable.poko_logo), "Poko", Modifier.size(52.dp))
            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(top = 8.dp)) {
                Text("PokoNihongo", fontSize = 24.sp, fontWeight = FontWeight.ExtraBold, color = Poko.ink)
                Text("日本語", color = Color.White, fontSize = 10.sp, fontWeight = FontWeight.Bold,
                    modifier = Modifier.padding(start = 6.dp).background(Color(0xFFDC2626), RoundedCornerShape(4.dp)).padding(horizontal = 4.dp, vertical = 1.dp))
            }
            Text(if (signup) "Tạo tài khoản để lưu từ vựng, ngữ pháp, chữ Hán và tiến độ học." else "Đăng nhập để vào trang học.", color = Poko.muted, fontSize = 13.sp,
                textAlign = androidx.compose.ui.text.style.TextAlign.Center, modifier = Modifier.padding(top = 4.dp, bottom = 16.dp))
            Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(Poko.soft).padding(3.dp)) {
                listOf(false to "Đăng nhập", true to "Đăng ký").forEach { (v, label) ->
                    Box(Modifier.weight(1f).heightIn(min = 44.dp).clip(RoundedCornerShape(12.dp))
                        .then(if (signup == v) Modifier.background(Poko.card).border(1.5.dp, Poko.accent, RoundedCornerShape(12.dp)) else Modifier)
                        .clickable(enabled = !busy) { signup = v; error = null }, contentAlignment = Alignment.Center) {
                        Text(label, fontSize = 14.sp, fontWeight = FontWeight.Bold, color = if (signup == v) Poko.ink else Poko.muted)
                    }
                }
            }
            androidx.compose.material3.OutlinedButton(onClick = { google() }, enabled = !busy, shape = RoundedCornerShape(14.dp),
                border = androidx.compose.foundation.BorderStroke(1.dp, Poko.line),
                modifier = Modifier.fillMaxWidth().padding(top = 12.dp).heightIn(min = 50.dp)) {
                Text("G", color = Color(0xFF4285F4), fontWeight = FontWeight.Black, fontSize = 18.sp, modifier = Modifier.padding(end = 10.dp))
                Text("Tiếp tục với Google", fontSize = 15.sp, fontWeight = FontWeight.Bold, color = Poko.ink, modifier = Modifier.weight(1f))
            }
            Row(Modifier.fillMaxWidth().padding(vertical = 14.dp), verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.weight(1f).height(1.dp).background(Poko.line))
                Text("hoặc dùng email", color = Poko.muted, fontSize = 12.sp, modifier = Modifier.padding(horizontal = 10.dp))
                Box(Modifier.weight(1f).height(1.dp).background(Poko.line))
            }
            @Composable fun Field(label: String, value: String, onChange: (String) -> Unit, placeholder: String, type: KeyboardType, last: Boolean = false,
                                  password: Boolean = false, hint: String? = null) {
                var show by remember { mutableStateOf(false) }
                Text(label, fontSize = 12.sp, fontWeight = FontWeight.Bold, color = Poko.ink, modifier = Modifier.fillMaxWidth().padding(bottom = 4.dp))
                OutlinedTextField(value, onChange, placeholder = { Text(placeholder, color = Poko.muted) }, singleLine = true,
                    visualTransformation = if (password && !show) PasswordVisualTransformation() else androidx.compose.ui.text.input.VisualTransformation.None,
                    trailingIcon = if (password) ({ PasswordEye(show) { show = !show } }) else null,
                    supportingText = hint?.let { { Text(it) } },
                    keyboardOptions = KeyboardOptions(keyboardType = type, imeAction = if (last) ImeAction.Done else ImeAction.Next),
                    keyboardActions = androidx.compose.foundation.text.KeyboardActions(onDone = { submit() }),
                    colors = androidx.compose.material3.OutlinedTextFieldDefaults.colors(unfocusedContainerColor = Poko.cream, focusedContainerColor = Poko.cream,
                        unfocusedBorderColor = Poko.line, focusedBorderColor = Poko.accent),
                    shape = RoundedCornerShape(14.dp), modifier = Modifier.fillMaxWidth().padding(bottom = 10.dp))
            }
            if (signup) {
                SignupSteps({ u, n, e, p ->
                    try { session.register(u, n, e, p); "" } catch (ex: AuthException) { ex.message ?: "Chưa tạo được tài khoản." }
                }, onSignedIn)
                return@Column
            }
            Field("Tên đăng nhập hoặc Email", id, { id = it }, "username hoặc email", KeyboardType.Email)
            Field("Mật khẩu", pw, { pw = it }, "Nhập mật khẩu", KeyboardType.Password, last = true, password = true)
            error?.let { Text(it, color = Poko.error, fontSize = 13.sp, modifier = Modifier.fillMaxWidth().padding(bottom = 6.dp)) }
            Button(onClick = { submit() }, enabled = !busy, shape = RoundedCornerShape(17.dp),
                colors = ButtonDefaults.buttonColors(containerColor = Poko.ink, contentColor = Poko.cream),
                modifier = Modifier.fillMaxWidth().padding(top = 8.dp).heightIn(min = 54.dp)) {
                if (busy) CircularProgressIndicator(color = Poko.cream, strokeWidth = 2.dp, modifier = Modifier.height(22.dp))
                else Text("Đăng nhập", fontSize = 15.5.sp, fontWeight = FontWeight.Bold)
            }
        }
    }
}
}


/** Web AuthModal .u062-eye: an eye that half-closes and gets a slash while the password is hidden (authFx.css). */
@Composable
private fun PasswordEye(show: Boolean, toggle: () -> Unit) {
    val open by androidx.compose.animation.core.animateFloatAsState(if (show) 1f else 0f, label = "eye")
    val lid = remember { androidx.compose.ui.graphics.vector.PathParser().parsePathString("M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z").toPath() }
    val ink = Poko.muted
    androidx.compose.foundation.layout.Box(Modifier.padding(end = 4.dp).size(44.dp).clip(RoundedCornerShape(12.dp))
        .clickable(role = androidx.compose.ui.semantics.Role.Button, onClick = toggle).a11y(if (show) "Ẩn mật khẩu" else "Hiện mật khẩu"), Alignment.Center) {
        androidx.compose.foundation.Canvas(Modifier.size(22.dp)) {
            val k = size.width / 24f
            val line = androidx.compose.ui.graphics.drawscope.Stroke(1.9f, cap = androidx.compose.ui.graphics.StrokeCap.Round, join = androidx.compose.ui.graphics.StrokeJoin.Round)
            scale(k, k, pivot = androidx.compose.ui.geometry.Offset.Zero) {
                scale(1f, 0.5f + 0.5f * open, pivot = androidx.compose.ui.geometry.Offset(12f, 12f)) {
                    drawPath(lid, ink, style = line); drawCircle(ink, 3f, androidx.compose.ui.geometry.Offset(12f, 12f), style = line)
                }
                // The slash draws in from the top-left as the eye closes.
                val t = 1f - open
                if (t > 0f) drawLine(ink, androidx.compose.ui.geometry.Offset(4f, 4f), androidx.compose.ui.geometry.Offset(4f + 16f * t, 4f + 16f * t), 1.9f, androidx.compose.ui.graphics.StrokeCap.Round)
            }
        }
    }
}
