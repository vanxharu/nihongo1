package app.nihongo.study.nativeapp

import androidx.compose.foundation.background
import androidx.compose.ui.Alignment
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
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.graphics.Brush
import androidx.compose.foundation.ScrollState
import androidx.compose.foundation.horizontalScroll
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/** The two faces of a flashcard: both are measured, only the shown one is placed, so the card keeps the taller face's size when it flips. */
@Composable
fun FlipFaces(flipped: Boolean, modifier: Modifier = Modifier, align: Alignment = Alignment.Center, front: @Composable () -> Unit, back: @Composable () -> Unit) =
    Layout({
        // The card merges its children for TalkBack: without this it would read out the answer on the hidden face.
        Box(if (flipped) Modifier.clearAndSetSemantics {} else Modifier) { front() }
        Box(if (flipped) Modifier else Modifier.clearAndSetSemantics {}) { back() }
    }, modifier) { faces, c ->
        val sized = faces.map { it.measure(c.copy(minHeight = 0)) }
        val card = IntSize(sized.maxOf { it.width }.coerceAtLeast(c.minWidth), sized.maxOf { it.height }.coerceAtLeast(c.minHeight))
        layout(card.width, card.height) { sized[if (flipped) 1 else 0].let { it.place(align.align(IntSize(it.width, it.height), card, layoutDirection)) } }
    }

/** The site's plain buttons (tp-btn / tp-ghost and their kin): primary fill, or surface with a line border. */
@Composable
fun WebButton(label: String, modifier: Modifier = Modifier, ghost: Boolean = false, enabled: Boolean = true, bg: Color? = null, fg: Color? = null, onClick: () -> Unit) =
    // A box so a button stretched to its row's height keeps the label centred.
    Box(modifier.alpha(if (enabled) 1f else 0.5f).clip(RoundedCornerShape(12.dp)).background(bg ?: if (ghost) Poko.card else Poko.brand)
        .then(if (ghost) Modifier.border(1.dp, Poko.line, RoundedCornerShape(12.dp)) else Modifier)
        .clickable(enabled = enabled, role = Role.Button, onClick = onClick).padding(horizontal = if (ghost) 14.dp else 18.dp, vertical = 10.dp), contentAlignment = Alignment.Center) {
        Text(label, color = fg ?: if (ghost) Poko.ink else Poko.onBrand, fontSize = if (ghost) 13.sp else 14.sp, fontWeight = if (ghost) FontWeight.Bold else FontWeight.ExtraBold,
            textAlign = TextAlign.Center, maxLines = 2)
    }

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
             ja: Boolean = false, enabled: Boolean = true, password: Boolean = false, number: Boolean = false, maxLines: Int = if (minLines == 1) 1 else Int.MAX_VALUE) {
    val focus = remember { MutableInteractionSource() }
    val focused by focus.collectIsFocusedAsState()
    BasicTextField(value, onValue, enabled = enabled, singleLine = maxLines == 1, minLines = minLines, maxLines = maxLines, interactionSource = focus,
        keyboardOptions = androidx.compose.foundation.text.KeyboardOptions(keyboardType = when { number -> androidx.compose.ui.text.input.KeyboardType.Number
            password -> androidx.compose.ui.text.input.KeyboardType.Password; else -> androidx.compose.ui.text.input.KeyboardType.Text }),
        visualTransformation = if (password) androidx.compose.ui.text.input.PasswordVisualTransformation() else androidx.compose.ui.text.input.VisualTransformation.None,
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

/** ui/SearchInput.tsx: 🔍, the field, ✕ to clear; line border that turns primary while focused. */
@Composable
fun WebSearch(value: String, onValue: (String) -> Unit, placeholder: String, modifier: Modifier = Modifier) {
    val focus = remember { MutableInteractionSource() }
    val focused by focus.collectIsFocusedAsState()
    androidx.compose.foundation.layout.Row(modifier.fillMaxWidth().heightIn(min = 44.dp).clip(RoundedCornerShape(12.dp)).background(Poko.card)
        .border(1.dp, if (focused) Poko.brand else Poko.line, RoundedCornerShape(12.dp)).padding(start = 12.dp),
        verticalAlignment = androidx.compose.ui.Alignment.CenterVertically) {
        Text("🔍", fontSize = 13.sp, color = Poko.muted)
        BasicTextField(value, onValue, singleLine = true, interactionSource = focus, cursorBrush = SolidColor(Poko.brand),
            textStyle = TextStyle(color = Poko.ink, fontSize = 14.sp), modifier = Modifier.weight(1f).padding(horizontal = 8.dp).a11y(placeholder),
            decorationBox = { inner -> Box { if (value.isEmpty()) Text(placeholder, color = Poko.muted, fontSize = 14.sp, maxLines = 1, overflow = androidx.compose.ui.text.style.TextOverflow.Ellipsis); inner() } })
        if (value.isNotEmpty()) Text("✕", color = Poko.muted, fontSize = 14.sp, textAlign = TextAlign.Center,
            modifier = Modifier.heightIn(min = 44.dp).clickable(role = Role.Button) { onValue("") }.padding(horizontal = 15.dp, vertical = 12.dp).a11y("Xóa tìm kiếm"))
    }
}

/** ui/SlidingTabs.tsx: pills in a canvas track, the chosen one on the accent colour. */
@Composable
fun <T> WebTabs(value: T, items: List<Pair<T, String>>, modifier: Modifier = Modifier, onChange: (T) -> Unit) =
    androidx.compose.foundation.layout.Row(modifier.clip(RoundedCornerShape(99.dp)).background(Poko.cream).border(1.dp, Poko.line, RoundedCornerShape(99.dp)).padding(4.dp)) {
        items.forEach { (k, label) ->
            Text(label, color = if (k == value) Poko.onBrand else Poko.muted, fontSize = 12.sp, fontWeight = FontWeight.Bold, maxLines = 1, softWrap = false,
                modifier = Modifier.clip(RoundedCornerShape(99.dp)).background(if (k == value) Poko.accent else Color.Transparent)
                    .clickable(role = Role.Tab) { onChange(k) }.semantics { selected = k == value }.padding(horizontal = 14.dp, vertical = 6.dp))
        }
    }

/** mascot MascotEmptyState: Poko, the two fixed lines, title, description and one plain button. */
@Composable
fun WebEmpty(title: String, description: String, action: String? = null, modifier: Modifier = Modifier, onAction: () -> Unit = {}) =
    androidx.compose.foundation.layout.Column(modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(Poko.card.copy(alpha = 0.7f))
        .border(1.dp, Poko.line, RoundedCornerShape(16.dp)).padding(horizontal = 24.dp, vertical = 40.dp),
        horizontalAlignment = androidx.compose.ui.Alignment.CenterHorizontally) {
        PokoMascot(7, 96.dp)
        Text("Chưa có dữ liệu ở đây nè!", color = Poko.ink, fontSize = 14.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(top = 4.dp))
        Text("Poko đang tìm kiếm cùng bạn 🔍", color = Poko.muted, fontSize = 12.sp)
        Text(title, color = Poko.ink, fontSize = 16.sp, fontWeight = FontWeight.Black, textAlign = TextAlign.Center, modifier = Modifier.padding(top = 16.dp))
        if (description.isNotEmpty()) Text(description, color = Poko.muted, fontSize = 12.sp, textAlign = TextAlign.Center, modifier = Modifier.padding(top = 4.dp))
        if (action != null) Text(action, color = Poko.ink, fontSize = 12.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(top = 16.dp)
            .shadow(1.dp, RoundedCornerShape(12.dp)).clip(RoundedCornerShape(12.dp)).background(Poko.card).clickable(role = Role.Button, onClick = onAction).padding(16.dp, 8.dp))
    }


/** A row that scrolls sideways when it doesn't fit, with a fade on each side that still hides chips, so they read as "more" and not as cut off. */
fun Modifier.fadingHorizontalScroll(state: ScrollState, edge: Color, reverse: Boolean = false): Modifier = drawWithContent {
    drawContent()
    val w = 20.dp.toPx()
    val hiddenStart = if (reverse) state.value < state.maxValue else state.value > 0
    val hiddenEnd = if (reverse) state.value > 0 else state.value < state.maxValue
    if (hiddenStart) drawRect(Brush.horizontalGradient(listOf(edge, edge.copy(alpha = 0f)), endX = w), size = size.copy(width = w))
    if (hiddenEnd) drawRect(Brush.horizontalGradient(listOf(edge.copy(alpha = 0f), edge), startX = size.width - w, endX = size.width),
        topLeft = androidx.compose.ui.geometry.Offset(size.width - w, 0f), size = size.copy(width = w))
}.horizontalScroll(state, reverseScrolling = reverse)

/** Same fade for a LazyRow. */
fun Modifier.fadeEdges(state: androidx.compose.foundation.lazy.LazyListState, edge: Color): Modifier = drawWithContent {
    drawContent()
    val w = 20.dp.toPx()
    if (state.canScrollBackward) drawRect(Brush.horizontalGradient(listOf(edge, edge.copy(alpha = 0f)), endX = w), size = size.copy(width = w))
    if (state.canScrollForward) drawRect(Brush.horizontalGradient(listOf(edge.copy(alpha = 0f), edge), startX = size.width - w, endX = size.width),
        topLeft = androidx.compose.ui.geometry.Offset(size.width - w, 0f), size = size.copy(width = w))
}
