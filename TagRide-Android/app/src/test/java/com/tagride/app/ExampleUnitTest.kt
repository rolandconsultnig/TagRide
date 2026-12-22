package com.tagride.app

import com.google.gson.GsonBuilder
import com.tagride.app.data.remote.RideDtoAdapterFactory
import com.tagride.app.data.remote.UserDto
import com.tagride.app.util.isSupportedPhoneNumber
import com.tagride.app.util.normalizeSupportedPhoneNumber
import org.junit.Assert.assertFalse
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class ExampleUnitTest {
    @Test
    fun supportsNationalPhoneNumbersWithTenOrElevenDigits() {
        assertTrue(isSupportedPhoneNumber("8022222445"))
        assertTrue(isSupportedPhoneNumber("08022222445"))
        assertFalse(isSupportedPhoneNumber("802222245"))
        assertFalse(isSupportedPhoneNumber("08022222a45"))
    }

    @Test
    fun normalizesNigerianPhoneNumbersForVerificationBinding() {
        assertEquals("2348022222445", normalizeSupportedPhoneNumber("08022222445"))
        assertEquals("2348022222445", normalizeSupportedPhoneNumber("+234 802 222 2445"))
        assertTrue(isSupportedPhoneNumber("+2348022222445"))
        assertFalse(isSupportedPhoneNumber("+15551234567"))
    }

    @Test
    fun parsesAccountRideIdsAndFullRideObjects() {
        val gson = GsonBuilder()
            .registerTypeAdapterFactory(RideDtoAdapterFactory())
            .create()
        val user = gson.fromJson(
            """{"rides":["507f1f77bcf86cd799439011",{"_id":"507f1f77bcf86cd799439012","pickup":"A","destination":"B","status":"completed"}]}""",
            UserDto::class.java,
        )

        assertEquals("507f1f77bcf86cd799439011", user.rides[0].id)
        assertEquals("A", user.rides[1].pickup)
        assertEquals("completed", user.rides[1].status)
    }
}
