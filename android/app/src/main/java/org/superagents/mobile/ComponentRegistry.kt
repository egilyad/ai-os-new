package org.superagents.mobile

enum class Availability { MOBILE, DESKTOP_ONLY }

data class MobileComponent(val id: String, val title: String, val availability: Availability)

object ComponentRegistry {
    val components = listOf(
        MobileComponent("assistant", "Assistant", Availability.MOBILE),
        MobileComponent("agents", "Агенты", Availability.MOBILE),
        MobileComponent("knowledge", "Знания", Availability.MOBILE),
        MobileComponent("settings", "Настройки", Availability.MOBILE),
        MobileComponent("browser", "Browser Operator", Availability.DESKTOP_ONLY),
        MobileComponent("graph", "Граф знаний", Availability.DESKTOP_ONLY),
        MobileComponent("engines", "Когнитивные движки", Availability.DESKTOP_ONLY)
    )
}
