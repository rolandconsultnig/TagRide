package com.tagride.app.util

import android.content.Context
import android.speech.tts.TextToSpeech
import com.tagride.app.data.remote.RouteStepDto
import java.util.Locale

enum class VoiceLanguage(val label: String, val shortCode: String) {
    ENGLISH("English", "EN"),
    PIDGIN("Pidgin", "PG"),
    YORUBA("Yoruba", "YO"),
    HAUSA("Hausa", "HA"),
    IGBO("Igbo", "IG"),
}

sealed interface VoiceCommand {
    data object AcceptRide : VoiceCommand
    data object DeclineRide : VoiceCommand
    data object Navigate : VoiceCommand
    data object Arrived : VoiceCommand
    data object RepeatDirections : VoiceCommand
    data object GoOnline : VoiceCommand
    data object GoOffline : VoiceCommand
    data object TriggerSos : VoiceCommand
    data object BookRide : VoiceCommand
    data object CancelRide : VoiceCommand
    data class SetDestination(val destination: String) : VoiceCommand
    data class Unrecognized(val spoken: String) : VoiceCommand
}

/**
 * Interactive Voice Guidance & Navigation Announcer powered by Android TextToSpeech.
 * Speaks turn-by-turn route advice, incoming ride offers, and live trip status updates
 * in English, Nigerian Pidgin, Yoruba, Hausa, or Igbo with zero external API latency.
 */
class VoiceNavigator(context: Context) : TextToSpeech.OnInitListener {
    private var tts: TextToSpeech? = TextToSpeech(context.applicationContext, this)
    private var ready = false
    private var pendingSpeech: String? = null

    @Volatile
    var enabled: Boolean = true

    @Volatile
    var language: VoiceLanguage = VoiceLanguage.ENGLISH
        set(value) {
            field = value
            applyLocale(value)
        }

    override fun onInit(status: Int) {
        if (status == TextToSpeech.SUCCESS) {
            ready = true
            applyLocale(language)
            tts?.setSpeechRate(0.98f)
            tts?.setPitch(1.0f)
            pendingSpeech?.let {
                pendingSpeech = null
                speak(it, interrupt = true)
            }
        }
    }

    private fun applyLocale(lang: VoiceLanguage) {
        val engine = tts ?: return
        val preferred = when (lang) {
            VoiceLanguage.ENGLISH, VoiceLanguage.PIDGIN -> Locale("en", "NG")
            VoiceLanguage.YORUBA -> Locale("yo", "NG")
            VoiceLanguage.HAUSA -> Locale("ha", "NG")
            VoiceLanguage.IGBO -> Locale("ig", "NG")
        }
        val res = engine.setLanguage(preferred)
        if (res == TextToSpeech.LANG_MISSING_DATA || res == TextToSpeech.LANG_NOT_SUPPORTED) {
            engine.setLanguage(Locale.UK)
        }
    }

    fun speak(text: String, interrupt: Boolean = true) {
        if (!enabled || text.isBlank()) return
        if (!ready) {
            pendingSpeech = text
            return
        }
        val mode = if (interrupt) TextToSpeech.QUEUE_FLUSH else TextToSpeech.QUEUE_ADD
        tts?.speak(text, mode, null, "tagride_${System.currentTimeMillis()}")
    }

    fun stop() {
        tts?.stop()
    }

    fun shutdown() {
        tts?.stop()
        tts?.shutdown()
        tts = null
        ready = false
    }

    fun announceRouteStep(step: RouteStepDto) {
        val dist = formatStepDistance(step.distanceMeters)
        val road = step.roadName.takeIf { it.isNotBlank() }
        val phrase = when (language) {
            VoiceLanguage.ENGLISH ->
                if (step.distanceMeters > 40) "In $dist, ${step.instruction}." else "${step.instruction}."
            VoiceLanguage.PIDGIN -> when {
                step.maneuverType == "arrive" -> "Oga, you don reach your destination!"
                step.modifier.contains("left") -> "For $dist front, turn left${road?.let { " enter $it" } ?: ""}. Drive jeje."
                step.modifier.contains("right") -> "For $dist front, turn right${road?.let { " enter $it" } ?: ""}. Drive jeje."
                step.maneuverType == "roundabout" -> "Enter roundabout for $dist, follow your exit${road?.let { " go $it" } ?: ""}."
                else -> "Just dey go straight for $dist${road?.let { " on $it" } ?: ""}."
            }
            VoiceLanguage.YORUBA -> when {
                step.maneuverType == "arrive" -> "O ti de ibi ti o n lo!"
                step.modifier.contains("left") -> "Ni iwaju $dist, yi si osi${road?.let { " lo si $it" } ?: ""}."
                step.modifier.contains("right") -> "Ni iwaju $dist, yi si otun${road?.let { " lo si $it" } ?: ""}."
                else -> "Ma lo taara fun $dist${road?.let { " lori $it" } ?: ""}."
            }
            VoiceLanguage.HAUSA -> when {
                step.maneuverType == "arrive" -> "Kun isa inda za ku!"
                step.modifier.contains("left") -> "A gaba $dist, juya hagu${road?.let { " zuwa $it" } ?: ""}."
                step.modifier.contains("right") -> "A gaba $dist, juya dama${road?.let { " zuwa $it" } ?: ""}."
                else -> "Ci gaba kai tsaye na $dist${road?.let { " a kan $it" } ?: ""}."
            }
            VoiceLanguage.IGBO -> when {
                step.maneuverType == "arrive" -> "I rutela ebe i na-aga!"
                step.modifier.contains("left") -> "N'ihu $dist, tugharia n'aka ekpe${road?.let { " banye $it" } ?: ""}."
                step.modifier.contains("right") -> "N'ihu $dist, tugharia n'aka nri${road?.let { " banye $it" } ?: ""}."
                else -> "Gaa n'ihu kwụ ọtọ maka $dist${road?.let { " na $it" } ?: ""}."
            }
        }
        speak(phrase, interrupt = true)
    }

    fun announceRouteOverview(summary: String, distanceMeters: Int, durationSeconds: Int) {
        val dist = formatStepDistance(distanceMeters)
        val eta = formatDurationMinutes(durationSeconds)
        val text = when (language) {
            VoiceLanguage.ENGLISH -> "Route ready. $summary. Estimated time is $eta for $dist."
            VoiceLanguage.PIDGIN -> "Road don clear! This journey na $dist, e go take about $eta."
            VoiceLanguage.YORUBA -> "Ona ti setan. Irin ajo naa je $dist, yoo gba bii $eta."
            VoiceLanguage.HAUSA -> "Hanya ta shirya. Tafiyar tana da nisan $dist, za ta dauki kusan $eta."
            VoiceLanguage.IGBO -> "Uzo di njikere. Njem a bu $dist, o ga-ewe ihe dika $eta."
        }
        speak(text, interrupt = true)
    }

    fun announceIncomingRide(
        pickup: String,
        pickupDistanceKm: Double? = null,
        longPickupApproved: Boolean = false,
    ) {
        val shortPickup = pickup.substringBefore(",").take(40)
        val distPart = pickupDistanceKm?.let {
            String.format(Locale.US, " %.1f kilometers away.", it)
        } ?: ""
        val bonusPart = if (longPickupApproved) " Extra 1000 Naira long pickup approved." else ""
        val text = when (language) {
            VoiceLanguage.ENGLISH ->
                "New trip assigned to you! Pickup at $shortPickup.$distPart$bonusPart"
            VoiceLanguage.PIDGIN ->
                "Oga, new ride don enter for you! Pickup na $shortPickup.$distPart$bonusPart"
            VoiceLanguage.YORUBA ->
                "Ibeere irin ajo tuntun ti de fun o! Ibi igbaniwole je $shortPickup.$distPart$bonusPart"
            VoiceLanguage.HAUSA ->
                "Sabon bukatar tafiya ya zo maka! Wurin dauka shine $shortPickup.$distPart$bonusPart"
            VoiceLanguage.IGBO ->
                "Aririo njem ohuru abiala gi! Ebe mburu bu $shortPickup.$distPart$bonusPart"
        }
        speak(text, interrupt = true)
    }

    fun announceOnlineStatus(isOnline: Boolean) {
        val text = when (language) {
            VoiceLanguage.ENGLISH ->
                if (isOnline) "You are now online and ready for TagRide requests. Keep 100 percent of your fares today."
                else "You are now offline."
            VoiceLanguage.PIDGIN ->
                if (isOnline) "You don dey online! Ready for TagRide jobs, keep 100 percent of your money."
                else "You don go offline. Rest well."
            VoiceLanguage.YORUBA ->
                if (isOnline) "O wa lori ayelujara bayi fun ise TagRide." else "O ti jade lori ayelujara."
            VoiceLanguage.HAUSA ->
                if (isOnline) "Yanzu kana kan layi don karbar tafiye-tafiye na TagRide." else "Yanzu ka sauka daga layi."
            VoiceLanguage.IGBO ->
                if (isOnline) "I no n'intaneti ugbu a maka oru TagRide." else "I puola n'intaneti."
        }
        speak(text, interrupt = true)
    }

    fun announceArrivedAtPickup() {
        val text = when (language) {
            VoiceLanguage.ENGLISH -> "You have arrived at pickup. Ask the rider for their 6 digit PIN to start the trip."
            VoiceLanguage.PIDGIN -> "You don reach pickup! Collect the 6 digit PIN from passenger to start trip."
            VoiceLanguage.YORUBA -> "O ti de ibi igbaniwole. Beere fun nomba PIN onisiro mefa lati bere irin ajo."
            VoiceLanguage.HAUSA -> "Kun isa wurin dauka. Tambayi fasinja lambar PIN mai lamba shida don fara tafiya."
            VoiceLanguage.IGBO -> "I rutela ebe mburu. Juo onye njem maka PIN nke nomba isii ka i malite njem."
        }
        speak(text, interrupt = true)
    }

    fun announceTripStarted(destination: String) {
        val shortDest = destination.substringBefore(",").take(40)
        val text = when (language) {
            VoiceLanguage.ENGLISH -> "Trip started! Follow the highlighted route to $shortDest. Drive safely."
            VoiceLanguage.PIDGIN -> "Trip don start! Follow the road on map go $shortDest. Drive carefully."
            VoiceLanguage.YORUBA -> "Irin ajo ti bere! Tele ona lo si $shortDest. Wa oko daradara."
            VoiceLanguage.HAUSA -> "Tafiya ta fara! Bi hanya zuwa $shortDest. Yi tuki a hankali."
            VoiceLanguage.IGBO -> "Njem amalitela! Soro uzo gaa $shortDest. Nyaa ugboala nke oma."
        }
        speak(text, interrupt = true)
    }

    fun announceTripCompleted(fareFormatted: String, isDriver: Boolean) {
        val text = if (isDriver) {
            when (language) {
                VoiceLanguage.ENGLISH -> "Trip completed! Collect $fareFormatted. You keep 100 percent with zero commission."
                VoiceLanguage.PIDGIN -> "Trip don finish! Collect your full $fareFormatted, zero commission!"
                VoiceLanguage.YORUBA -> "Irin ajo ti pari! Gba $fareFormatted patapata, ko si owo ise."
                VoiceLanguage.HAUSA -> "Tafiya ta kare! Karbi $fareFormatted duka, babu kudin kwamishon."
                VoiceLanguage.IGBO -> "Njem agwula! Nata $fareFormatted dum, enweghi ugwo komishon."
            }
        } else {
            when (language) {
                VoiceLanguage.ENGLISH -> "You have arrived at your destination. Your trip fare is $fareFormatted. Thank you for riding with TagRide."
                VoiceLanguage.PIDGIN -> "We don reach! Your fare na $fareFormatted. Thank you for choosing TagRide."
                VoiceLanguage.YORUBA -> "O ti de ibi ti o n lo. Owo irin ajo je $fareFormatted. O seun fun lilo TagRide."
                VoiceLanguage.HAUSA -> "Kun isa inda za ku. Kudin tafiya $fareFormatted. Mun gode da amfani da TagRide."
                VoiceLanguage.IGBO -> "I rutela ebe i na-aga. Ugwo njem bu $fareFormatted. Daalu maka iji TagRide."
            }
        }
        speak(text, interrupt = true)
    }

    fun announceRiderStatus(status: String, driverName: String?) {
        val name = driverName?.takeIf { it.isNotBlank() } ?: "Your driver"
        val text = when (status) {
            "accepted" -> when (language) {
                VoiceLanguage.PIDGIN -> "$name don accept your ride! He dey come meet you now."
                else -> "$name has accepted your ride and is heading to your pickup point."
            }
            "ongoing" -> when (language) {
                VoiceLanguage.PIDGIN -> "Your trip don start! Follow your live route on the map."
                else -> "Your trip has started. You can follow live route directions on the map."
            }
            "cancelled" -> "Your ride has been cancelled."
            else -> ""
        }
        if (text.isNotBlank()) speak(text, interrupt = true)
    }

    companion object {
        fun parseVoiceCommand(spokenText: String): VoiceCommand {
            val lower = spokenText.trim().lowercase(Locale.US)
            return when {
                lower.contains("accept") || lower.contains("pick") || lower.contains("confirm") ->
                    VoiceCommand.AcceptRide
                lower.contains("decline") || lower.contains("reject") || lower.contains("skip") ->
                    VoiceCommand.DeclineRide
                lower.contains("navigate") || lower.contains("google map") || lower.contains("open map") ->
                    VoiceCommand.Navigate
                lower.contains("arrived") || lower.contains("reach") || lower.contains("here") ->
                    VoiceCommand.Arrived
                lower.contains("repeat") || lower.contains("direction") || lower.contains("route") || lower.contains("where") ->
                    VoiceCommand.RepeatDirections
                lower.contains("go online") || lower.contains("start work") || lower.contains("online") ->
                    VoiceCommand.GoOnline
                lower.contains("go offline") || lower.contains("stop work") || lower.contains("offline") ->
                    VoiceCommand.GoOffline
                lower.contains("sos") || lower.contains("emergency") || lower.contains("help me") ->
                    VoiceCommand.TriggerSos
                lower.contains("book") || lower.contains("request ride") ->
                    VoiceCommand.BookRide
                lower.contains("cancel") ->
                    VoiceCommand.CancelRide
                lower.startsWith("go to ") || lower.startsWith("take me to ") || lower.startsWith("destination ") -> {
                    val dest = spokenText
                        .replace(Regex("^(go to|take me to|destination)\\s+", RegexOption.IGNORE_CASE), "")
                        .trim()
                    if (dest.length >= 3) VoiceCommand.SetDestination(dest)
                    else VoiceCommand.Unrecognized(spokenText)
                }
                else -> VoiceCommand.Unrecognized(spokenText)
            }
        }
    }
}
