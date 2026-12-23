package app.nihongo.study.nativeapp

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Test
import java.io.File

/** mail-preview.json holds the web's renderMail output (made with tsx from src/data/mailTemplates.ts). */
class MailPreviewTest {
    @Test fun matchesWebRenderMail() {
        val fx = Json.parseToJsonElement(javaClass.classLoader!!.getResource("mail-preview.json").readText()).jsonObject
        val defs = Json.parseToJsonElement(File("src/main/assets/data/admin-config.json").readText()).jsonObject["mails"]!!.jsonArray.map { it.jsonObject }
        val sample = fx["sample"]!!.jsonObject
        fx.filterKeys { it != "sample" }.forEach { (key, v) ->
            val o = v.jsonObject; val r = o["r"]!!.jsonObject
            val (subject, html) = MailPreview.render(o["tpl"]!!.jsonObject, defs.first { it["key"] == JsonPrimitive(key) }, sample, "https://nihongojlpt.vercel.app")
            assertEquals(key, (r["subject"] as JsonPrimitive).content, subject)
            assertEquals(key, (r["html"] as JsonPrimitive).content, html)
        }
    }
}
