using System;using System.Collections.Generic;using System.Drawing;using System.Drawing.Drawing2D;using System.Drawing.Text;using System.Drawing.Imaging;using System.IO;using System.Globalization;
public static class Fit {
  class T{public bool B;public char C;public int W;public double[] P;}
  public static double[] Render(string font,float px,bool bold,char c,double fx,double fy,int mode,out int W,out int H){
    W=24;H=44;double[] r=new double[W*H];
    using(var b=new Bitmap(W,H,PixelFormat.Format32bppArgb))using(var g=Graphics.FromImage(b))using(var f=new Font(font,px,bold?FontStyle.Bold:FontStyle.Regular,GraphicsUnit.Pixel)){
      g.Clear(Color.White);g.PixelOffsetMode=PixelOffsetMode.Default;
      var sf=StringFormat.GenericTypographic;
      if(mode==0){g.TextRenderingHint=TextRenderingHint.AntiAlias;g.DrawString(c.ToString(),f,Brushes.Black,(float)(6+fx),(float)(4+fy),sf);}
      else if(mode==1){g.TextRenderingHint=TextRenderingHint.AntiAlias;g.TranslateTransform((float)(6+fx),(float)(4+fy));g.DrawString(c.ToString(),f,Brushes.Black,0,0,sf);}
      else {g.SmoothingMode=SmoothingMode.AntiAlias;using(var p=new GraphicsPath()){p.AddString(c.ToString(),f.FontFamily,(int)f.Style,px,new PointF((float)(6+fx),(float)(4+fy)),sf);g.FillPath(Brushes.Black,p);}}
      for(int y=0;y<H;y++)for(int x=0;x<W;x++)r[y*W+x]=255-b.GetPixel(x,y).G;
    }return r;}
  static double Err(T t,double[] r,int W,int H,int dy,int dx){double s=0,n=0;for(int y=0;y<11;y++)for(int x=-1;x<=t.W;x++){double a=x>=0&&x<t.W?t.P[y*t.W+x]:0;int X=x+dx,Y=y+dy;double v=X>=0&&X<W&&Y>=0&&Y<H?r[Y*W+X]:0;s+=(a-v)*(a-v);n+=a*a;}return Math.Sqrt(s/n);}
  public static void Main2(string cs){
    var ts=new List<T>();bool on=false;foreach(string raw in File.ReadAllLines(cs)){string line=raw;int k=line.IndexOf("Data = @\"");if(k>=0){on=true;line=line.Substring(k+9);}if(!on)continue;string l=line.Trim().TrimEnd(';').TrimEnd('"');var a=l.Split(' ');if(a.Length<4)break;var t=new T{B=a[0]=="b",C=a[1][0],W=int.Parse(a[2])};t.P=new double[t.W*11];for(int i=0;i<t.P.Length;i++)t.P[i]=255-Convert.ToInt32(a[3].Substring(i*2,2),16);ts.Add(t);if(line.EndsWith("\";"))break;}
    Console.WriteLine("templates "+ts.Count);
    var have=new HashSet<string>();foreach(var f in new InstalledFontCollection().Families)have.Add(f.Name);
    foreach(string fn in new[]{"Angsana New","AngsanaUPC","Browallia New","Cordia New","EucrosiaUPC","JasmineUPC","DilleniaUPC","KodchiangUPC","FreesiaUPC","IrisUPC","LilyUPC","Times New Roman","Tahoma"}){
      if(!have.Contains(fn)){Console.WriteLine("no "+fn);continue;}
      string best="";double be=9;
      for(int mode=0;mode<3;mode++)for(float px=14;px<34;px+=0.5f){double e=Score(ts,fn,px,mode,2,false);if(e<be){be=e;best="mode "+mode+" px "+px;}}
      Console.WriteLine(fn+" coarse "+be.ToString("0.000")+" "+best);
      if(be<0.45){int m=int.Parse(best.Split(' ')[1]);float p0=float.Parse(best.Split(' ')[3],CultureInfo.InvariantCulture);double b2=9;float bp=0;int bm=0;for(int mode=0;mode<3;mode++)for(float px=p0-0.6f;px<=p0+0.6f;px+=0.05f){double e=Score(ts,fn,px,mode,4,false);if(e<b2){b2=e;bp=px;bm=mode;}}
        Console.WriteLine("  fine "+b2.ToString("0.000")+" mode "+bm+" px "+bp);Score(ts,fn,bp,bm,8,true);}
    }}
  static double Score(List<T> ts,string fn,float px,int mode,int q,bool show){double tot=0;var cache=new Dictionary<string,List<double[]>>();int W=24,H=44;
    // แถวเดียวกันต้องเลื่อนแนวตั้งเท่ากัน: หา fy ที่ดีที่สุดต่อสไตล์
    foreach(bool bold in new[]{false,true}){double bs=1e9;string bi="";for(int j=0;j<q;j++){double fy=(double)j/q;
        var rs=new Dictionary<char,List<double[]>>();foreach(var t in ts){if(t.B!=bold||rs.ContainsKey(t.C))continue;var l=new List<double[]>();for(int i=0;i<q;i++)l.Add(Render(fn,px,bold,t.C,(double)i/q,fy,mode,out W,out H));rs[t.C]=l;}
        for(int dy=2;dy<30;dy++){double s=0;string info="";foreach(var t in ts){if(t.B!=bold)continue;double e=9;int ph=0;for(int i=0;i<q;i++)for(int dx=3;dx<12;dx++){double v=Err(t,rs[t.C][i],W,H,dy,dx);if(v<e){e=v;ph=i;}}s+=e;info+=" "+t.C+":"+e.ToString("0.00")+"@"+ph;if(s>bs)break;}if(s<bs){bs=s;bi="fy "+fy+" dy "+dy+info;}}}
      tot+=bs;if(show)Console.WriteLine("  "+(bold?"bold ":"reg ")+bi);}
    return tot/ts.Count;}
}
