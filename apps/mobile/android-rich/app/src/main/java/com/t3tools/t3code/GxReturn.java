package com.t3tools.t3code;

import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.TimeUnit;

/** One local browser return, only for the redirect and state issued by the current GX flow. */
final class GxReturn implements Closeable {
  private final String origin, state, authority;
  private final ServerSocket socket;
  private final long deadline;
  private volatile Socket current;

  private static Map<String,String> query(URI uri) throws IOException {
    Map<String,String> values = new HashMap<>();
    String raw = uri.getRawQuery();
    if (raw == null) throw new IOException();
    for (String pair : raw.split("&")) {
      String[] kv = pair.split("=",2);
      String key = URLDecoder.decode(kv[0],"UTF-8");
      if (values.put(key,kv.length==1 ? "" : URLDecoder.decode(kv[1],"UTF-8")) != null)
        throw new IOException();
    }
    return values;
  }

  GxReturn(String url) throws IOException {
    URI auth = URI.create(url);
    Map<String,String> q = query(auth);
    state = q.get("state");
    origin = q.get("redirect_uri");
    if (!"https".equals(auth.getScheme()) || auth.getHost()==null || auth.getRawUserInfo()!=null
        || !"S256".equals(q.get("code_challenge_method")) || q.get("code_challenge")==null
        || state==null || state.length()<16 || origin==null
        || !origin.matches("http://127[.]0[.]0[.]1:[2-5][0-9]{4}/callback")) throw new IOException();
    URI redirect = URI.create(origin);
    authority = redirect.getRawAuthority();
    socket = new ServerSocket(redirect.getPort(),4,InetAddress.getByName("127.0.0.1"));
    socket.setSoTimeout(1000);
    deadline = System.nanoTime() + TimeUnit.MINUTES.toNanos(10);
  }

  private String read(Socket client) throws IOException {
    InputStream in=client.getInputStream();
    StringBuilder headers=new StringBuilder();
    long end=System.nanoTime()+TimeUnit.SECONDS.toNanos(3);
    while (headers.length()<32768 && System.nanoTime()<end) {
      int c=in.read();
      if (c<0 || c>127) return null;
      headers.append((char)c);
      if (c!=10 || headers.length()<4 || !headers.substring(headers.length()-4).equals("\r\n\r\n")) continue;
      String[] lines=headers.toString().split("\r\n");
      String[] request=lines[0].split(" ");
      if (request.length!=3 || !"GET".equals(request[0]) || !request[1].startsWith("/callback?")) return null;
      int hosts=0;
      for(int i=1;i<lines.length;i++) {
        if (lines[i].regionMatches(true,0,"Host:",0,5)) {
          if (!lines[i].substring(5).trim().equals(authority)) return null;
          hosts++;
        }
      }
      if(hosts!=1) return null;
      URI path=URI.create(request[1]);
      if(path.getRawFragment()!=null) return null;
      Map<String,String> q=query(path);
      if (!state.equals(q.get("state")) || q.containsKey("code")==q.containsKey("error")
          || "".equals(q.get("code")) || "".equals(q.get("error"))) return null;
      return origin+"?"+path.getRawQuery();
    }
    return null;
  }

  String await() throws IOException {
    while(!socket.isClosed() && System.nanoTime()<deadline) {
      try(Socket peer=socket.accept()) {
        current=peer;
        if(socket.isClosed()) return null;
        peer.setSoTimeout(2000);
        String result=null;
        try { result=read(peer); } catch (IllegalArgumentException | IOException ignored) {}
        String msg=result==null ? "คำขอไม่ตรงกับรอบนี้" : "กลับไปที่แอป GX เพื่อดูผลการเข้าสู่ระบบ";
        byte[] body=("<!doctype html><html lang=th><meta charset=utf-8><meta name=viewport content='width=device-width,initial-scale=1'><title>GX</title><body style='font:20px sans-serif;background:#091739;color:white;text-align:center;padding:20vh 8vw'><b style='font-size:48px;color:#54eaca'>GX</b><p>"+msg+"</p></body></html>").getBytes(StandardCharsets.UTF_8);
        try {
          OutputStream out=peer.getOutputStream();
          out.write(("HTTP/1.1 "+(result==null?"400 Bad Request":"200 OK")+"\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: "+body.length+"\r\nCache-Control: no-store\r\nContent-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'\r\nReferrer-Policy: no-referrer\r\nConnection: close\r\n\r\n").getBytes(StandardCharsets.US_ASCII));
          out.write(body);
          out.flush();
        } catch(IOException ignored) {}
        if(result!=null) return result;
      } catch(SocketTimeoutException ignored) {
      } catch(IOException failure) {
        if(socket.isClosed()) return null;
        throw failure;
      } finally { current=null; }
    }
    return null;
  }
  public void close() {
    try {socket.close();} catch(IOException ignored) {}
    Socket peer=current;
    if(peer!=null) try {peer.close();} catch(IOException ignored) {}
  }
}
