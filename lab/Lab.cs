using System;using System.Collections.Generic;using System.Drawing;using System.Drawing.Imaging;using System.Drawing.Text;using System.Globalization;using System.Text;using PosSales;
public static class Lab{
  static readonly double[] R={200,314,451,565,680,794,908,1046,1159};
  public static void Dump(){for(int fy=0;fy<4;fy++)foreach(var t in Reader.Render(16.7f,11,fy)){var b=new StringBuilder();foreach(double v in t.P)b.Append(((int)(255-v)).ToString("x2"));Console.WriteLine("TPL "+(t.Bold?"b":"r")+fy+" "+t.C+" "+t.W+" "+b);}}
  public static Bitmap Make(Random r,double k,out decimal net,out DateTime day){
    decimal scale=(decimal)Math.Pow(10,r.Next(2,6)+r.NextDouble());decimal goods=Math.Round((decimal)(1+r.NextDouble()*9)*scale,2),disc=r.Next(5)==0?0:Math.Round(goods*(decimal)r.NextDouble()*0.05m,2);net=goods-disc;
    decimal ex=r.Next(4)==0?0:Math.Round(net*(decimal)r.NextDouble()*0.3m,2),incl=net-ex,pre=Math.Round(incl/1.07m,2),vat=incl-pre;day=new DateTime(2026,1,1).AddDays(r.Next(900));
    decimal?[] v={goods,disc==0?(decimal?)null:disc,net,ex==0?(decimal?)null:ex,pre,vat,incl,null,net};
    int W=(int)(1366*Math.Max(1,k)),H=(int)(736*Math.Max(1,k));var b=new Bitmap(W,H,PixelFormat.Format32bppArgb);
    using(var g=Graphics.FromImage(b))using(var f=new Font("Angsana New",(float)(16.7*k),FontStyle.Regular,GraphicsUnit.Pixel))using(var fb=new Font("Angsana New",(float)(16.7*k),FontStyle.Bold,GraphicsUnit.Pixel)){
      g.Clear(Color.White);g.TextRenderingHint=TextRenderingHint.AntiAlias;int left=100,w=(int)Math.Round(1166*k);double y0=420*k;foreach(double y in new[]{0.0,20,62})g.FillRectangle(Brushes.Black,left,(int)(y0+y*k),w,1);
      float y1=(float)(y0+20*k-4*k+r.NextDouble()),y2=(float)(y0+42*k-4*k+r.NextDouble());double j=r.NextDouble()*2-1;
      g.DrawString(Dates.Pos(day),f,Brushes.Black,(float)(left+3*k+r.NextDouble()),y1,StringFormat.GenericTypographic);g.DrawString("Grand Total :",fb,Brushes.Black,(float)(left+17*k),y2,StringFormat.GenericTypographic);
      for(int i=0;i<9;i++)if(v[i].HasValue){string s=v[i].Value.ToString("#,##0.00",CultureInfo.InvariantCulture);foreach(bool bo in new[]{false,true}){var fo=bo?fb:f;float x=(float)(left+(R[i]+j)*k)-g.MeasureString(s,fo,9999,StringFormat.GenericTypographic).Width;g.DrawString(s,fo,Brushes.Black,x,bo?y2:y1,StringFormat.GenericTypographic);}}
    }return b;}
  public static void Save(double k,int n,string dir){var r=new Random(7);System.IO.Directory.CreateDirectory(dir);for(int i=0;i<n;i++){decimal net;DateTime d;using(var b=Make(r,k,out net,out d))b.Save(dir+"/"+i.ToString("000")+"_"+net.ToString("0.00",CultureInfo.InvariantCulture)+"_"+d.ToString("yyyyMMdd",CultureInfo.InvariantCulture)+".png");}}
}
