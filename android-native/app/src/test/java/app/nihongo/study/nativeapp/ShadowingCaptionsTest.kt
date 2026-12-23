package app.nihongo.study.nativeapp

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.doubleOrNull
import org.junit.Assert.assertEquals
import org.junit.Test
import java.io.File

/** Same results as the web's utils/shadowing.ts (fixture made by running the web functions with tsx). */
class ShadowingCaptionsTest {
    private val fx = Json.parseToJsonElement(javaClass.classLoader!!.getResource("shadowing-captions-fixture.json")!!.readText()).obj()!!
    private fun JsonObject.view() = listOf(str("id"), str("text"), (this["start"] as JsonPrimitive).doubleOrNull, (this["end"] as JsonPrimitive).doubleOrNull)

    @Test fun prepareMatchesWeb() {
        val got = ShadowingCaptions.prepare(fx["input"].arr().mapNotNull { it.obj() }).map { it.view() }
        assertEquals(fx["prepared"].arr().mapNotNull { it.obj()?.view() }, got)
    }

    @Test fun alignmentMatchesWeb() {
        val e = Json.parseToJsonElement(File("../../public/shadowing-alignments/I3kvL128MIQ.json").readText())
        assertEquals((fx["aligned"] as JsonPrimitive).content.toInt(), ShadowingCaptions.alignment(e, "I3kvL128MIQ")?.size)
        assertEquals(null, ShadowingCaptions.alignment(e, "other"))
    }

    @Test fun overlappingCaptionsEndAtNext() {
        val cues = parseCues(Json.parseToJsonElement("""{"cues":[{"text":"あ","start":0,"end":5},{"text":"い","start":3,"end":6}]}"""))
        assertEquals(listOf(3.0, 6.0), cues.map { it.end })
    }
}
