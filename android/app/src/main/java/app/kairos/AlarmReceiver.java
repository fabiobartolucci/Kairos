package app.kairos;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import androidx.core.content.ContextCompat;

public class AlarmReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent in) {
        int i = in.getIntExtra("i", 0);
        int n = in.getIntExtra("n", 0);
        if ("app.kairos.SVEGLIA".equals(in.getAction())) Programma.sveglie(c);   /* prossima occorrenza settimanale */
        Intent s = new Intent(c, AlarmService.class);
        s.setAction(AlarmService.A_SUONA);
        s.putExtra("i", i);
        s.putExtra("n", n);
        try { ContextCompat.startForegroundService(c, s); } catch (Throwable e) { }
    }
}
