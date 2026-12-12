package com.ardindan.app.ui

import androidx.activity.compose.BackHandler
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.saveable.listSaver
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.snapshots.SnapshotStateList
import androidx.compose.runtime.toMutableStateList
import com.ardindan.app.data.CaseRepository

/**
 * Basit yığın tabanlı gezinme. Rotalar metin olarak tutulur, böylece ekran döndürmede korunur:
 * home, setup:new, setup:<id>, case:<id>, task:<id>:<taskId>, glossary, about
 */
@Composable
fun AppRoot(openCaseId: String?, onOpened: () -> Unit) {
    val stack = rememberSaveable(
        saver = listSaver<SnapshotStateList<String>, String>(
            save = { it.toList() },
            restore = { it.toMutableStateList() },
        ),
    ) { mutableListOf("home").toMutableStateList() }

    val cases by CaseRepository.cases.collectAsState()

    fun push(route: String) = stack.add(route)
    fun pop() {
        if (stack.size > 1) stack.removeAt(stack.lastIndex)
    }
    fun replaceTop(route: String) {
        stack[stack.lastIndex] = route
    }

    LaunchedEffect(openCaseId) {
        if (openCaseId != null) {
            if (CaseRepository.get(openCaseId) != null) {
                stack.clear()
                stack.add("home")
                stack.add("case:$openCaseId")
            }
            onOpened()
        }
    }

    BackHandler(enabled = stack.size > 1) { pop() }

    val route = stack.last()
    val parts = route.split(":")
    when (parts[0]) {
        "home" -> HomeScreen(
            cases = cases,
            onOpen = { push("case:$it") },
            onNew = { push("setup:new") },
            onGlossary = { push("glossary") },
            onAbout = { push("about") },
        )

        "setup" -> {
            val existing = parts.getOrNull(1)?.takeIf { it != "new" }?.let { id -> cases.firstOrNull { it.id == id } }
            SetupScreen(
                existing = existing,
                onBack = { pop() },
                onSaved = { id -> if (existing == null) replaceTop("case:$id") else pop() },
                onDeleted = {
                    stack.clear()
                    stack.add("home")
                },
            )
        }

        "case" -> {
            val c = cases.firstOrNull { it.id == parts.getOrNull(1) }
            if (c == null) {
                LaunchedEffect(route) { pop() }
            } else {
                CaseScreen(
                    case = c,
                    onBack = { pop() },
                    onEdit = { push("setup:${c.id}") },
                    onOpenTask = { taskId -> push("task:${c.id}:$taskId") },
                )
            }
        }

        "task" -> {
            val c = cases.firstOrNull { it.id == parts.getOrNull(1) }
            val taskId = parts.getOrNull(2)
            if (c == null || taskId == null) {
                LaunchedEffect(route) { pop() }
            } else {
                TaskDetailScreen(case = c, taskId = taskId, onBack = { pop() })
            }
        }

        "glossary" -> GlossaryScreen(onBack = { pop() })
        "about" -> AboutScreen(onBack = { pop() })
        else -> LaunchedEffect(route) { pop() }
    }
}
