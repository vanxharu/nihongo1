package app.nihongo.study.nativeapp

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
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

@Composable
fun LoginScreen(session: Session, onSignedIn: () -> Unit) {
    var id by remember { mutableStateOf("") }
    var pw by remember { mutableStateOf("") }
    // Sign-up shares the password field; the identifier field becomes the email.
    var signup by remember { mutableStateOf(false) }
    var user by remember { mutableStateOf("") }
    var name by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    val scope = rememberCoroutineScope()
    val submit = {
        if (!busy) scope.launch {
            busy = true; error = null
            try { if (signup) session.register(user, name, id, pw) else session.signIn(id, pw); onSignedIn() } catch (e: AuthException) { error = e.message } finally { busy = false }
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
        Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).heightIn(min = maxHeight).padding(28.dp),
        verticalArrangement = Arrangement.Center,
    ) {
        Text("PokoNihongo", fontSize = 30.sp, fontWeight = FontWeight.ExtraBold, color = Poko.ink)
        Text(if (signup) "Tạo tài khoản mới để bắt đầu học." else "Đăng nhập để vào trang học.", color = Poko.muted, modifier = Modifier.padding(top = 4.dp, bottom = 24.dp))
        if (signup) {
            OutlinedTextField(user, { user = it.lowercase().replace(Regex("[^a-z0-9_]"), "") }, label = { Text("Tên đăng nhập") },
                supportingText = { Text("Viết liền không dấu, số và gạch dưới") }, singleLine = true,
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Ascii, imeAction = ImeAction.Next),
                shape = RoundedCornerShape(16.dp), modifier = Modifier.fillMaxWidth())
            OutlinedTextField(name, { name = it }, label = { Text("Tên hiển thị (không bắt buộc)") }, singleLine = true,
                keyboardOptions = KeyboardOptions(imeAction = ImeAction.Next),
                shape = RoundedCornerShape(16.dp), modifier = Modifier.fillMaxWidth().padding(bottom = 12.dp))
        }
        OutlinedTextField(id, { id = it }, label = { Text(if (signup) "Email" else "Tên đăng nhập hoặc Email") }, singleLine = true,
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email, imeAction = ImeAction.Next),
            shape = RoundedCornerShape(16.dp), modifier = Modifier.fillMaxWidth())
        OutlinedTextField(pw, { pw = it }, label = { Text("Mật khẩu") }, singleLine = true,
            visualTransformation = PasswordVisualTransformation(),
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password, imeAction = ImeAction.Done),
            keyboardActions = androidx.compose.foundation.text.KeyboardActions(onDone = { submit() }),
            shape = RoundedCornerShape(16.dp), modifier = Modifier.fillMaxWidth().padding(top = 12.dp))
        error?.let { Text(it, color = Color(0xFFDC2626), modifier = Modifier.padding(top = 12.dp)) }
        Button(onClick = { submit() }, enabled = !busy, shape = RoundedCornerShape(16.dp),
            colors = ButtonDefaults.buttonColors(containerColor = Poko.ink),
            modifier = Modifier.fillMaxWidth().padding(top = 20.dp).heightIn(min = 54.dp)) {
            if (busy) CircularProgressIndicator(color = Color.White, strokeWidth = 2.dp, modifier = Modifier.height(22.dp))
            else Text(if (signup) "Tạo tài khoản" else "Đăng nhập", fontSize = 16.sp, fontWeight = FontWeight.Bold)
        }
        androidx.compose.material3.OutlinedButton(onClick = { google() }, enabled = !busy, shape = RoundedCornerShape(16.dp),
            modifier = Modifier.fillMaxWidth().padding(top = 12.dp).heightIn(min = 54.dp)) {
            Text("Đăng nhập bằng Google", fontSize = 16.sp, fontWeight = FontWeight.Bold, color = Poko.ink, textAlign = androidx.compose.ui.text.style.TextAlign.Center)
        }
        androidx.compose.material3.TextButton({ signup = !signup; error = null }, enabled = !busy, modifier = Modifier.fillMaxWidth().padding(top = 8.dp)) {
            Text(if (signup) "Đã có tài khoản? Đăng nhập" else "Chưa có tài khoản? Tạo tài khoản", fontSize = 15.sp, fontWeight = FontWeight.Bold, color = Poko.brandDeep)
        }
    }
}
}
