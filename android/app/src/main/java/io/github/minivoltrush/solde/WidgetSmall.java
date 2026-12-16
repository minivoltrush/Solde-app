package io.github.minivoltrush.solde;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
/* Petit widget 2 × 1 : le reste à vivre par jour. */
public class WidgetSmall extends AppWidgetProvider {
  @Override public void onUpdate(Context c, AppWidgetManager m, int[] ids) { Widget.refresh(c); }
}
