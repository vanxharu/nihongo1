package app.nihongo.study.nativeapp

import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class BankDeeplinkTest {
    private fun bank(id: String) = JsonObject(mapOf("bankId" to JsonPrimitive(id), "account" to JsonPrimitive("83301"), "accountName" to JsonPrimitive("NGUYEN HUU VAN")))

    @Test fun fillsAccountAmountAndMemo() {
        val link = bankDeeplink("mb", bank("970416"), 49000, "NH1A2B3C")!!
        assertEquals(true, link.startsWith("https://dl.vietqr.io/pay?app=mb&ba=83301@acb&am=49000&tn=NH1A2B3C&bn=NGUYEN+HUU+VAN&url="))
        assertEquals(true, bankDeeplink("acb", bank("ACB"), 1000, "x")!!.contains("ba=83301@acb"))
    }

    @Test fun unknownBankHasNoLink() = assertNull(bankDeeplink("mb", bank("999999"), 1000, "x"))
}
