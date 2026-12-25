package org.superagents.mobile

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            MaterialTheme(colorScheme = lightColorScheme(
                primary = Color(0xFFA4472C),
                background = Color(0xFFFFF8F2),
                surface = Color(0xFFFFF8F2)
            )) { MobileApp() }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun MobileApp() {
    var selected by rememberSaveable { mutableStateOf("assistant") }
    var menu by rememberSaveable { mutableStateOf(false) }
    val component = ComponentRegistry.components.firstOrNull { it.id == selected }
    Scaffold(topBar = {
        TopAppBar(title = { Text("SuperAgents") }, navigationIcon = {
            TextButton(onClick = { menu = !menu }) { Text("Меню") }
        })
    }) { insets ->
        Column(Modifier.fillMaxSize().padding(insets).padding(16.dp)) {
            if (menu) {
                LazyColumn(Modifier.fillMaxWidth().weight(1f)) {
                    items(ComponentRegistry.components) { item ->
                        TextButton(onClick = { selected = item.id; menu = false }) {
                            Text(item.title)
                        }
                    }
                }
            } else {
                Text(component?.title ?: "Компонент", style = MaterialTheme.typography.headlineMedium)
                Spacer(Modifier.height(16.dp))
                Text(when {
                    component?.availability == Availability.DESKTOP_ONLY -> "Этот раздел работает только на ПК"
                    selected == "assistant" -> "Добро пожаловать в SuperAgents Mobile"
                    else -> "Раздел в разработке"
                })
            }
        }
    }
}
