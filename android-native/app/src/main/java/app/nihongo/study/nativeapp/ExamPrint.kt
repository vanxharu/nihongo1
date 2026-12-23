package app.nihongo.study.nativeapp

import android.content.Context
import android.print.PrintAttributes
import android.print.PrintManager
import android.webkit.WebView
import android.webkit.WebViewClient

/** web JlptModernExamView printExam: the paper, a bubble answer sheet and the key, as one printable page. */
object ExamPrint {
    private fun esc(t: String) = t.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("\"", "&quot;")

    fun html(exam: Exam): String {
        val qs = exam.questions
        val body = qs.mapIndexed { i, q ->
            val img = q.imageUrl?.let { "<img src=\"${esc(if (it.startsWith("http")) it else BuildConfig.SITE + it)}\">" }.orEmpty()
            "<div class=\"q\">${if (q.heading.isNotEmpty()) "<p class=\"h\">${esc(q.heading)}</p>" else ""}<p><b class=\"n\">${q.paperNo ?: (i + 1)}</b> " +
                (if (q.passage.isNotEmpty()) "<span class=\"o\">${esc(q.passage).replace("\n", "<br>")}</span><br>" else "") +
                "${esc(q.question).replace("\n", "<br>")}</p>$img<p class=\"o\">${q.options.mapIndexed { k, o -> "${k + 1}. ${esc(o)}" }.joinToString("　　")}</p></div>"
        }.joinToString("")
        val sheet = qs.mapIndexed { i, q -> "<div class=\"r\"><span>${q.paperNo ?: (i + 1)}</span>${(1..4).joinToString("") { "<i>$it</i>" }}</div>" }.joinToString("")
        val key = qs.mapIndexed { i, q -> "${q.paperNo ?: (i + 1)}:${q.correct + 1}" }.joinToString("　")
        return "<html><head><meta charset=\"utf-8\"><title>${esc(exam.title)}</title><style>body{font:14px/1.9 \"Noto Serif JP\",\"Yu Mincho\",serif;margin:24px;color:#000}" +
            ".q{break-inside:avoid;margin:10px 0}.h{font-weight:700;border-bottom:1px solid #000}.n{border:1px solid #000;padding:0 4px}.o{margin-left:2em}img{max-width:100%;max-height:300px}" +
            ".r{display:flex;gap:10px;align-items:center;margin:3px 0}.r span{width:30px}.r i{width:22px;height:22px;border:1px solid #000;border-radius:50%;text-align:center;font-style:normal;font-size:11px;line-height:22px}" +
            ".pg{page-break-before:always}</style></head><body><h2>${esc(exam.title)}</h2>$body<div class=\"pg\"><h3>Phiếu tô đáp án</h3>$sheet</div>" +
            "<div class=\"pg\"><h3>Đáp án</h3><p>$key</p></div></body></html>"
    }

    /**
     * Android: the web's print() becomes the system print dialog (save as PDF or a printer).
     * The off-screen WebView only lays the page out for printing; it is never shown.
     */
    // Kept until the print job finishes: it reads from this view after print() returns.
    private var job: WebView? = null

    fun print(c: Context, exam: Exam) {
        val web = WebView(c).also { job = it }
        web.settings.javaScriptEnabled = false
        web.webViewClient = object : WebViewClient() {
            override fun onPageFinished(view: WebView, url: String?) {
                val inner = view.createPrintDocumentAdapter(exam.title)
                // Let go of the view (and the screen it was made from) once the print job is done.
                val adapter = object : android.print.PrintDocumentAdapter() {
                    override fun onStart() = inner.onStart()
                    override fun onLayout(o: PrintAttributes?, n: PrintAttributes?, s: android.os.CancellationSignal?, cb: LayoutResultCallback?, e: android.os.Bundle?) = inner.onLayout(o, n, s, cb, e)
                    override fun onWrite(p: Array<out android.print.PageRange>?, d: android.os.ParcelFileDescriptor?, s: android.os.CancellationSignal?, cb: WriteResultCallback?) = inner.onWrite(p, d, s, cb)
                    override fun onFinish() { inner.onFinish(); if (job === view) { job = null; view.destroy() } }
                }
                (c.getSystemService(Context.PRINT_SERVICE) as PrintManager)
                    .print(exam.title, adapter, PrintAttributes.Builder().setMediaSize(PrintAttributes.MediaSize.ISO_A4).build())
            }
        }
        web.loadDataWithBaseURL(BuildConfig.SITE, html(exam), "text/html", "utf-8", null)
    }
}
