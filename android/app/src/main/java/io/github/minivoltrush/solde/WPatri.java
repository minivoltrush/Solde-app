package io.github.minivoltrush.solde;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.os.Bundle;
public class WPatri extends AppWidgetProvider {
  @Override public void onUpdate(Context c, AppWidgetManager m, int[] ids) { WidgetKit.update(c, WidgetKit.PATRI, ids); }
  @Override public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, Bundle o) { WidgetKit.update(c, WidgetKit.PATRI, new int[]{ id }); }
}
