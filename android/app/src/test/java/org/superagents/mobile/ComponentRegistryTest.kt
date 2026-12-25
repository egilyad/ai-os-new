package org.superagents.mobile

import org.junit.Assert.*
import org.junit.Test

class ComponentRegistryTest {
    @Test fun idsAreUnique() {
        val ids = ComponentRegistry.components.map { it.id }
        assertEquals(ids.size, ids.toSet().size)
    }
    @Test fun desktopOnlyEntriesExist() {
        assertTrue(ComponentRegistry.components.any { it.availability == Availability.DESKTOP_ONLY })
    }
}
