package com.t3tools.t3code;
import java.io.*;
import java.net.*;
import java.util.concurrent.*;
import java.nio.charset.StandardCharsets;
public final class GxReturnTest {
  private static String send(int port,String path, String host) throws Exception {
    try(Socket client=new Socket("127.0.0.1",port)){
      client.setSoTimeout(4000);
      client.getOutputStream().write(("GET "+path+" HTTP/1.1\r\nHost: "+host+"\r\n\r\n").getBytes(StandardCharsets.US_ASCII));
      return new String(client.getInputStream().readAllBytes(),StandardCharsets.UTF_8);
    }
  }
  public static void main(String[] args) throws Exception {
    int port;
    try(ServerSocket temp=new ServerSocket(0,1,InetAddress.getLoopbackAddress())){ port=temp.getLocalPort(); }
    String host="127.0.0.1:"+port, redirect="http://"+host+"/callback";
    String state="gx-test-only-state", auth="https://test.invalid/authorize?code_challenge_method=S256&code_challenge=fixture&state="+state+"&redirect_uri="+URLEncoder.encode(redirect,"UTF-8");
    String path="/callback?state="+state+"&code=fixture";
    for(String bad:new String[]{auth.replace("127.0.0.1","192.0.2.1"),auth.replace("S256","plain"),auth.replace("https:","http:")}){
      try(GxReturn ignored=new GxReturn(bad)){ throw new AssertionError(); }catch(IOException correct){}
    }
    try(GxReturn flow=new GxReturn(auth)) {
      CompletableFuture<String> result=CompletableFuture.supplyAsync(()->{try{return flow.await();}catch(Exception ex){throw new RuntimeException(ex);}});
      for(String invalid:new String[]{"/favicon.ico",path.replace(state,"wrong"),path+"&code=duplicate",path+"&error=access_denied",path.replace("/callback","/other")}) {
        assert send(port,invalid,host).contains("400 Bad Request");
      }
      assert send(port,path,"example.invalid").contains("400 Bad Request");
      String body=send(port,path,host);
      assert body.contains("200 OK")&&!body.contains("fixture")&&!body.contains(state);
      assert result.get(3,TimeUnit.SECONDS).equals("http://"+host+path);
    }
    try(Socket fail=new Socket("127.0.0.1",port)){throw new AssertionError();}catch(ConnectException correct){}
    try(GxReturn cancel=new GxReturn(auth)){cancel.close();assert cancel.await()==null;}
    System.out.println("GX return tests passed: origin, PKCE, state, path, duplicate, host, browser reply, completion, shutdown, cancel");
  }
}
