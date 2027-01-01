package app.kairos;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

public class SfondoReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent in) {
        Programma.applicaSfondo(c);
        Programma.sfondo(c);
    }
}
