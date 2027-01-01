package app.kairos;

import android.content.Context;
import android.content.SharedPreferences;

final class Store {
    static SharedPreferences p(Context c) {
        return c.getApplicationContext().getSharedPreferences("kairos", Context.MODE_PRIVATE);
    }
}
