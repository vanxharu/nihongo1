package app.nihongo.study.nativeapp

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

/** Lenient readers for the site's JSON (fields are often missing or of mixed type). */
fun JsonElement?.obj(): JsonObject? = this as? JsonObject
fun JsonElement?.arr(): List<JsonElement> = (this as? JsonArray).orEmpty()
fun JsonObject?.str(key: String): String = (this?.get(key) as? JsonPrimitive)?.content?.takeIf { it != "null" }.orEmpty()
fun JsonObject?.int(key: String): Int? = (this?.get(key) as? JsonPrimitive)?.content?.toIntOrNull()
fun JsonObject?.strs(key: String): List<String> = this?.get(key).arr().mapNotNull { (it as? JsonPrimitive)?.content }
