package com.ardindan.app

import android.app.Application
import com.ardindan.app.data.CaseRepository
import com.ardindan.app.notify.Reminders

class ArdindanApp : Application() {
    override fun onCreate() {
        super.onCreate()
        CaseRepository.init(this)
        Reminders.setup(this)
    }
}
