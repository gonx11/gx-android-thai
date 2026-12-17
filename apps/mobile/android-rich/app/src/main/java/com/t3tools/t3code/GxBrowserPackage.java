package com.t3tools.t3code;

import android.content.Intent;
import android.net.Uri;
import com.facebook.react.ReactPackage;
import com.facebook.react.bridge.*;
import com.facebook.react.uimanager.ViewManager;
import java.util.*;

public final class GxBrowserPackage implements ReactPackage {
  @Override public List<NativeModule> createNativeModules(ReactApplicationContext ctx) {
    return Collections.singletonList(new Browser(ctx));
  }
  @Override public List<ViewManager> createViewManagers(ReactApplicationContext ctx) {
    return Collections.emptyList();
  }
  public static final class Browser extends ReactContextBaseJavaModule {
    private GxReturn receiver;
    private String owner;
    Browser(ReactApplicationContext ctx) { super(ctx); }
    @Override public String getName() { return "GxBrowser"; }
    private synchronized void clear() {
      if(receiver!=null) receiver.close();
      receiver=null;
      owner=null;
    }
    @Override public void invalidate() { clear();super.invalidate(); }
    @ReactMethod public synchronized void stop(String id) {
      if (id.equals(owner)) clear();
    }
    @ReactMethod public synchronized void prepare(String link,String id,Promise p) {
      clear();
      try {
        receiver=new GxReturn(link);
        owner=id;
        p.resolve(true);
      } catch(Exception ignored) { p.resolve(false); }
    }
    @ReactMethod public synchronized void receive(String id,Promise p) {
      final GxReturn target=receiver;
      if(target==null || !id.equals(owner)) {p.resolve(null);return;}
      new Thread(()->{
        String result=null;
        try {result=target.await();} catch(Exception ignored) {}
        synchronized(Browser.this) {
          if(receiver!=target) result=null;
          else clear();
        }
        p.resolve(result);
      },"GX-OAuth-return").start();
    }
    @ReactMethod public void openBrowser(String link,Promise p) {
      try {
        Uri uri=Uri.parse(link);
        if(!"https".equals(uri.getScheme())||uri.getHost()==null||uri.getUserInfo()!=null) throw new IllegalArgumentException();
        Intent chromeIntent=new Intent(Intent.ACTION_VIEW,uri).addCategory(Intent.CATEGORY_BROWSABLE)
          .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK).setPackage("com.android.chrome");
        try {
          getReactApplicationContext().startActivity(chromeIntent);
          p.resolve(true);
          return;
        } catch(android.content.ActivityNotFoundException ignored) {
          Intent fallbackIntent=new Intent(Intent.ACTION_VIEW,uri).addCategory(Intent.CATEGORY_BROWSABLE)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
          getReactApplicationContext().startActivity(fallbackIntent);
          p.resolve(true);
        }
      } catch(Exception ignored) { p.resolve(false); }
    }
  }
}
