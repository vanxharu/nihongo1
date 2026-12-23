package app.nihongo.study.nativeapp

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsFocusedAsState
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/** The site's plain buttons (tp-btn / tp-ghost and their kin): primary fill, or surface with a line border. */
@Composable
fun WebButton(label: String, modifier: Modifier = Modifier, ghost: Boolean = false, enabled: Boolean = true, onClick: () -> Unit) =
    Text(label, color = if (ghost) Poko.ink else Poko.onBrand, fontSize = if (ghost) 13.sp else 14.sp, fontWeight = if (ghost) FontWeight.Bold else FontWeight.ExtraBold,
        textAlign = TextAlign.Center, maxLines = 1, softWrap = false,
        modifier = modifier.alpha(if (enabled) 1f else 0.5f).clip(RoundedCornerShape(12.dp)).background(if (ghost) Poko.card else Poko.brand)
            .then(if (ghost) Modifier.border(1.dp, Poko.line, RoundedCornerShape(12.dp)) else Modifier)
            .clickable(enabled = enabled, role = Role.Button, onClick = onClick).padding(horizontal = if (ghost) 14.dp else 18.dp, vertical = 10.dp))

/** The site's pill chips (tp-chip): surface + line border, primary fill when on. */
@Composable
fun WebChip(on: Boolean, label: String, onClick: () -> Unit) =
    Text(label, color = if (on) Poko.onBrand else Poko.muted, fontSize = 12.5.sp, fontWeight = FontWeight.Bold, maxLines = 1, softWrap = false,
        modifier = Modifier.clip(RoundedCornerShape(99.dp)).background(if (on) Poko.brand else Poko.card)
            .border(1.dp, if (on) Poko.brand else Poko.line, RoundedCornerShape(99.dp)).clickable(role = Role.Button, onClick = onClick)
            .semantics { selected = on }.padding(horizontal = 13.dp, vertical = 5.dp))

/** The site's textarea / input: line border, primary border when focused, muted placeholder. */
@Composable
fun WebField(value: String, onValue: (String) -> Unit, placeholder: String, modifier: Modifier = Modifier, minLines: Int = 1, fontSize: Int = 16,
             ja: Boolean = false, enabled: Boolean = true) {
    val focus = remember { MutableInteractionSource() }
    val focused by focus.collectIsFocusedAsState()
    BasicTextField(value, onValue, enabled = enabled, singleLine = minLines == 1, minLines = minLines, interactionSource = focus,
        textStyle = TextStyle(color = Poko.ink, fontSize = fontSize.sp, lineHeight = (fontSize * 1.5f).sp, localeList = if (ja) JaLocale else androidx.compose.ui.text.intl.LocaleList.current),
        cursorBrush = SolidColor(Poko.brand),
        modifier = modifier.fillMaxWidth().heightIn(min = 44.dp).clip(RoundedCornerShape(14.dp)).background(Poko.card)
            .border(1.dp, if (focused) Poko.brand else Poko.line, RoundedCornerShape(14.dp)).semantics { }.a11y(placeholder),
        decorationBox = { inner ->
            Box(Modifier.padding(horizontal = 14.dp, vertical = 12.dp)) {
                if (value.isEmpty()) Text(placeholder, color = Poko.muted, fontSize = fontSize.sp)
                inner()
            }
        })
}

/** Soft tint of a colour on the surface, like color-mix(in srgb, c N%, transparent) over --ui-surface. */
fun mix(c: Color, f: Float) = androidx.compose.ui.graphics.lerp(Poko.card, c, f)

/** border-style:dashed, as the site draws hint buttons. */
fun Modifier.dashed(color: Color, radius: androidx.compose.ui.unit.Dp, width: androidx.compose.ui.unit.Dp = 1.dp) = drawBehind {
    val w = width.toPx()
    drawRoundRect(color, topLeft = androidx.compose.ui.geometry.Offset(w / 2, w / 2), size = androidx.compose.ui.geometry.Size(size.width - w, size.height - w),
        cornerRadius = androidx.compose.ui.geometry.CornerRadius(radius.toPx()),
        style = androidx.compose.ui.graphics.drawscope.Stroke(w, pathEffect = androidx.compose.ui.graphics.PathEffect.dashPathEffect(floatArrayOf(3 * w, 3 * w))))
}

/** The site's tp-card / panel: surface, line border, 16 px corners. */
@Composable
fun WebCard(modifier: Modifier = Modifier, content: @Composable androidx.compose.foundation.layout.ColumnScope.() -> Unit) =
    androidx.compose.foundation.layout.Column(modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(Poko.card)
        .border(1.dp, Poko.line, RoundedCornerShape(16.dp)).padding(14.dp), content = content)
