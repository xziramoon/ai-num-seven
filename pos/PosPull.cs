// ดึงยอดขายจากรายงาน 4.14.2 ของ Sea & Hill POS โดยกดเมนูตามที่บันทึกไว้ แล้วอ่านตัวเลขจากภาพรายงาน
// กดเฉพาะเมนูรายงาน · ก่อนคลิกทุกครั้งตรวจว่าใต้เมาส์คือปุ่มที่ตั้งใจ · อ่านเลขแล้วต้องบวกลบลงตัวทุกช่อง ไม่งั้นไม่ใช้
// ส่วนนี้ไม่ต่อเน็ต ไม่เก็บและไม่กรอกรหัสผ่าน POS (C# 5 สำหรับ Windows PowerShell 5.1)
using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Imaging;
using System.Globalization;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Windows.Forms;
#if !TEST
using System.Windows.Automation;
#endif

namespace PosSales {
  public class StopException : Exception { public StopException(string m) : base(m) { } }
  public class UserStop : StopException { public UserStop(string m) : base(m) { } } // คนใช้เครื่องอยู่
  public class Nudge : StopException { public bool Used; public Nudge(bool used) : base("มีคนใช้เมาส์หรือคีย์บอร์ด") { Used = used; } } // พักแล้วทำต่อเอง
  public class NotReady : StopException { public NotReady(string m) : base(m) { } } // POS ยังไม่พร้อม
  public class NoSale : StopException { public NoSale(string m) : base(m) { } }

  public class Sales {
    public DateTime Date; public decimal Goods, Discount, After, Exempt, PreTax, Vat, Incl, Zero, Net; public Rectangle Page;
    public bool Same(Sales o) { return o != null && Date == o.Date && Goods == o.Goods && Discount == o.Discount && Net == o.Net && Vat == o.Vat; }
  }

  // ---------- อ่านตัวเลขจากภาพรายงาน ----------
  // ฟอนต์รายงานคือ Angsana New 16.7px (ยืนยันกับภาพจริงแล้ว) แบบตัวเลขจึงสร้างจากฟอนต์เดียวกันครบทุกตำแหน่งย่อยของพิกเซล
  public static class Reader {
    public class Tpl { public char C; public bool Bold; public int W; public double[] P; }
    class Set { public int H; public List<Tpl>[] F = new List<Tpl>[4]; } // F = เลื่อนแนวตั้งทีละเศษสี่ส่วนพิกเซล
    const float Px = 16.7f; const string Chars = "0123456789,./"; static readonly Dictionary<int, Set> cache = new Dictionary<int, Set>();
    const string Data = @"b , 2 ffffffffffffffffffffffff00850000ff85bfd9ffff
b , 3 ffffffffffffffffffffffffffffffffffff633cff6300ccff94f3ccccffffffff
b , 3 ffffffffffffffffffffffffffffffffffffa300e6a30094ffbfccd9bfffffffff
b , 3 ffffffffffffffffffffffffffffffffffffd900bfd90051fff394f3b1f3ffffff
b . 2 ffffffffffffffffffffffff3c853c85ffffffffffff
b . 2 ffffffffffffffffffffffff853c853cffffffffffff
b . 3 ffffffffffffffffffffffffffffffffffffbf00e6bf00e6ffffffffffffffffff
b . 3 ffffffffffffffffffffffffffffffffffffe600bfe600bfffffffffffffffffff
b / 4 ffff74f3ffff74ffffbfb1ffff74e6ffff63ffffd9a3ffff85d9ffff51ffffffffffffffffffffffffffffff
b / 4 ffffb1bfffff74fffff374ffffb1b1ffff74f3ffff74ffffbfa3ffff74e6ffffffffffffffffffffffffffff
b / 4 ffffe685ffffa3d9ffff63ffffe674ffffb1bfffff74fffff363ffffb1b1ffffffffffffffffffffffffffff
b / 4 ffffff63ffffd9a3ffff85e6ffff51ffffe685ffffa3d9ffff51ffffe674ffffffffffffffffffffffffffff
b 0 5 f3510085ff743cf300cc0094ff00940094ff00510094ff00510094ff00947451f300ccf3510085ffffffffffffffffffffffffffffffff
b 0 5 ff850051f3b100f33c946351ff51515151ff51005151ff51006351ff5151b100f33c94ff850051f3ffffffffffffffffffffffffffffff
b 0 6 ffb10025d9ffe600bf8551ffa300ff9400ff9400ff9400cc9400ff9400cca300ff9400ffe600cc8551ffffb10025d9ffffffffffffffffffffffffffffffffffffff
b 0 6 ffd92500b1ffff2585bf00f3d900cccc00cccc00cccc0094cc00cccc0094d900cccc00ccff2594bf00f3ffd92500b1ffffffffffffffffffffffffffffffffffffff
b 1 4 d98525ff000000ffff5100ffff5100ffff5100ffff5100ffff3c00f300000000ffffffffffffffffffffffff
b 1 5 e6a33cccff510000ccffff9400ccffff9400ccffff9400ccffff9400ccffff8500bfff51000000ccffffffffffffffffffffffffffffff
b 1 5 f3b16394ff94000094ffffcc0094ffffcc0094ffffcc0094ffffcc0094ffffbf0085ff9400000094ffffffffffffffffffffffffffffff
b 1 5 ffbf7463ffcc000051ffffff0051ffffff0051ffffff0051ffffff0051fffff3003cffcc00000051ffffffffffffffffffffffffffffff
b 2 5 f3510051f394f3a300a3ffffcc00b1ffffbf00f3ffff51d9ffffbfb1ff85f3000000636300000094ffffffffffffffffffffffffffffff
b 2 5 ff850025d9b1d9d90063ffffff0074fffff300ccffff94a3ffffe685ff85ff51000000a300000051ffffffffffffffffffffffffffffff
b 2 6 ffb10000b1ffe6a3f32500ffffffff5125ffffffff3c94ffffffcc63ffffffff74f3bfccff94000000d9d900000000ffffffffffffffffffffffffffffffffffffff
b 2 6 ffd9250085ffff85ff6300d9ffffff9400e6ffffff8551fffffff33cf3ffffff94d9f394ffcc000000a3f325000000ccffffffffffffffffffffffffffffffffffff
b 3 5 f3510051f385f3a300ccffff7400d9ff940051fffff3940094ffffff5151ffffff94942574ccb1ffffffffffffffffffffffffffffffff
b 3 5 ff850025d9b1ccd90094ffffb100a3ffcc0000f3ffffb10051ffffff9400ffffffcc517451bfb1f3ffffffffffffffffffffffffffffff
b 3 6 ffb10000b1ffe694f32551ffffffd90063ffffff0000ccffffffcc3c00f3ffffffcc00ccffffffff00f3b125b1bfd9ffffffffffffffffffffffffffffffffffffff
b 3 6 ffd9250085ffff74ff6300fffffff33c00ffffff510094ffffffe66300ccfffffff30094ffffffff51ccd92594ccbfffffffffffffffffffffffffffffffffffffff
b 4 5 ffffff6394ffffa30094ffd9940094f394cc0094a3f3cc00940000000000ffffcc0094ffffcc0094ffffffffffffffffffffffffffffff
b 4 6 ffffffa351ffffffd90051fffff3b10051ffff94f30051ffbfd9ff0051ff5100000000ccffffff0051ffffffff0051ffffffffffffffffffffffffffffffffffffff
b 4 6 ffffffd900fffffff32500ffffffa35100ffffb1d95100ffe6b1ff5100ff940000000094ffffff5100ffffffff5100ffffffffffffffffffffffffffffffffffffff
b 4 6 fffffff325ccffffff6300ccffffbf7400ccffd9b19400ccff94ff9400cccc0000000051ffffff9400ccffffff9400ccffffffffffffffffffffffffffffffffffff
b 5 5 ff25000085e6000000bfb1e6ffffff63003cbfff00000000b1ffffbf3c51ffffffb1a325000094ffffffffffffffffffffffffffffffff
b 5 5 ff7400003cff25000085e6b1ffffffa3002594ff6300000074ffffd96300ffffffe66374000074f3ffffffffffffffffffffffffffffff
b 5 6 ffb1000000f3ff7400003cffff94ffffffffd9000074f3ffa300000025ffffffe69400ccfffffff351ffb1000051d9ffffffffffffffffffffffffffffffffffffff
b 5 6 ffe6000000bfffb1000000f3ff94ffffffffff000063d9ffd900000000e6fffff3b10094ffffffff74d9d9000025bfffffffffffffffffffffffffffffffffffffff
b 6 5 ffffb13c51ff7400a3f3a300ccffff25000025d90085d900740085ff00515125f300a3d90000a3ffffffffffffffffffffffffffffffff
b 6 5 ffffcc6300ffb10085e6d90094ffff74002500b1513cf32525513cff51009400e63c63f33c0085f3ffffffffffffffffffffffffffffff
b 6 6 ffffe67400ccffd90051d9fff32551ffffffb100250085ff9400f36300e69400f39400cccc00b18500ffff740051e6ffffffffffffffffffffffffffffffffffffff
b 6 6 fffff3942594fff33c25bfffff6300f3ffffe600250051f3cc00bfa300b1cc00bfcc0094f30074bf00d9ffb10025ccffffffffffffffffffffffffffffffffffffff
b 7 5 630000006300000000a3ffffff25e6ffffd93cffffffa385ffffff51d9fffff300ffffffb174ffffffffffffffffffffffffffffffffff
b 7 5 a3000000005100000063ffffff74b1ffffff00f3ffffd93cffffff94a3ffffff3cd9ffffe625ffffffffffffffffffffffffffffffffff
b 7 6 d900000000d99400000000ffffffffb174ffffffff63bfffffffff00f3ffffffcc63ffffffff85a3ffffffff25e6ffffffffffffffffffffffffffffffffffffffff
b 7 6 ff00000000a3cc00000000d9ffffffe625ffffffffa385ffffffff63bfffffffff00ffffffffbf63ffffffff74b1ffffffffffffffffffffffffffffffffffffffff
b 8 5 d9250051d9003cff3c940025f351b185002585fff3943c00bf3cccf3005100a3f3007494000063f3ffffffffffffffffffffffffffffff
b 8 5 f3510025bf6300f385515100d99474bf000051ffff947400858594ff3c005163ff3c25bf25003cd9ffffffffffffffffffffffffffffff
b 8 6 ff85000094ffa300bfbf00ff9400a3cc25ffe600003ce6ffffb194003cffbf51ff8500cc9425f38500e6d9510025b1ffffffffffffffffffffffffffffffffffffff
b 8 6 ffb1000074f3d90085f300cccc0063ff00e6ff3c0025bfffffd9940000e6e600ffbf0094cc00d9bf00b1f374000085ffffffffffffffffffffffffffffffffffffff
b 9 5 ff740085ffb13cf300b15151ff51515100f35100b1003c003cffffb100bfe69400b1ff0063ccffffffffffffffffffffffffffffffffff
b 9 6 ffb10051f3ffe600f35174ff9400ff9400ff9400cc9400ccd925003c00f3ffffd90085fff3b10074ffff513cb1ffffffffffffffffffffffffffffffffffffffffff
b 9 6 ffd90025d9ffff25bf9425ffcc00cccc00cccc0094cc0094f351005100bffffff33c3cffffbf3c3cf3ff942594f3ffffffffffffffffffffffffffffffffffffffff
b 9 6 fff33c00b1ffff7485cc00e6ff0094ff0094ff0051ff0051ff8500510085ffffff7400e6ffd96300d9ffcc0074e6ffffffffffffffffffffffffffffffffffffffff
r , 2 ffffffffffffffffffffffffffff2585e68525d9ffff
r , 2 ffffffffffffffffffffffffffff743cf37463b1ffff
r , 3 ffffffffffffffffffffffffffffffffffffffffffb100e6ff94d99485ffffffff
r , 3 ffffffffffffffffffffffffffffffffffffffffffe600bfffcca3cc51f3ffffff
r . 2 ffffffffffffffffffffffffffff25ccffffffffffff
r . 2 ffffffffffffffffffffffffffff7494ffffffffffff
r . 2 ffffffffffffffffffffffffffffb151ffffffffffff
r . 2 ffffffffffffffffffffffffffffe600ffffffffffff
r / 3 ffff94ffff94ffd9bfff94ffff94ffd9bfff94ffff94ffffffffffffffffffffff
r / 4 ffffbfd9ffff94ffffff94ffffbfd9ffff94ffffff94ffffbfd9ffff94ffffffffffffffffffffffffffffff
r / 4 fffff3a3ffffb1e6ffff94fffff3a3ffffb1e6ffff94fffff3a3ffffb1e6ffffffffffffffffffffffffffff
r / 4 ffffff94ffffe6b1ffffa3f3ffff94ffffe6b1ffffa3f3ffff94ffffe6b1ffffffffffffffffffffffffffff
r 0 5 f35100b1ff74a3f33cd900f3ffa39400ffffcc5100ffffcc5100f3ff949494a3f325ccf35100b1ffffffffffffffffffffffffffffffff
r 0 5 ff850074ffb163ff74a363bfffd95151ccffff0051ccffff0063bfffcc51cc63ff6394ff850074ffffffffffffffffffffffffffffffff
r 0 6 ffb1003cf3ffe625f3b163ffa385ffff00ff9494ffff51cc9494ffff51cca385ffff00fff33cf3a351ffffb1003cf3ffffffffffffffffffffffffffffffffffffff
r 0 6 ffd92500d9ffff25d9d925ffd93cffff63cccc51ffff9494cc51ffff9494d93cffff51ccff51d9d900f3ffd92500d9ffffffffffffffffffffffffffffffffffffff
r 1 4 cc51ccffb13cccffff51ccffff51ccffff51ccffff51ccffff3cbfff000000ccffffffffffffffffffffffff
r 1 4 e67494ffb18594ffff9494ffff9494ffff9494ffff9494ffff8585ff51000094ffffffffffffffffffffffff
r 1 4 f39463ffb1bf51ffffcc51ffffcc51ffffcc51ffffcc51ffffbf3cff94000051ffffffffffffffffffffffff
r 1 4 ffb125ffccd900ffffff00ffffff00ffffff00ffffff00fffff300f3cc000000ffffffffffffffffffffffff
r 2 5 d9250085ff85d9f325b1ffffff85a3ffffff74e6ffffd9a3fffff3a3fffff3a3ffffff7400000074ffffffffffffffffffffffffffffff
r 2 5 f3510051f3b1b1ff6374ffffffbf63ffffffa3bffffff385ffffffa3f3ffffa3f3ffffb100000025ffffffffffffffffffffffffffffff
r 2 6 ff850025d9ffe674ffa325fffffffff300ffffffffd985ffffffff85f3ffffffbfd9ffffffbfd9ffffffd900000000e6ffffffffffffffffffffffffffffffffffff
r 2 6 ffb10000b1ffff63f3d900e6ffffffff3cd9ffffffff51ffffffffa3d9ffffffd9bfffffffd9bffffffff33c000000b1ffffffffffffffffffffffffffffffffffff
r 3 5 d92500b1ff74f3b151fffff37494ffff5100ccffffffcc25f3ffffff51ccffffe651ff000051d9ffffffffffffffffffffffffffffffff
r 3 5 f3510085ff94d9e600ffffffa351ffff940094ffffffe63cccffffff9494fffff363e6630025bfffffffffffffffffffffffffffffffff
r 3 5 ff850051f3cca3f33cccffffcc25f3ffcc0063f3fffff37494ffffffcc51ffffff94b1a3000094ffffffffffffffffffffffffffffffff
r 3 5 ffb10025d9f374ff7494ffffe63cccffff0025e6ffffffa351ffffffff00ffffffcc74d9000074f3ffffffffffffffffffffffffffffff
r 4 5 fffff325ffffffa300ffffbfd900fff3a3ff00ff94ffff00ff0000000000ffffff00ffffffff00ffffffffffffffffffffffffffffffff
r 4 6 ffffff63ccffffffbf25ccffffe6b151ccffff94ff51ccffb1e6ff51ccff5100000000ccffffff51ccffffffff51ccffffffffffffffffffffffffffffffffffffff
r 4 6 ffffffa394ffffffd95194ffffff949494ffffa3f39494ffd9bfff9494ff940000000094ffffff9494ffffffff9494ffffffffffffffffffffffffffffffffffffff
r 4 6 ffffffd951fffffff37451ffffffa3bf51ffffcccccc51fff3a3ffcc51ffcc0000000051ffffffcc51ffffffffcc51ffffffffffffffffffffffffffffffffffffff
r 5 5 ff940000e6f3a3ffffff940074f3ffffe6943cffffffff74d9ffffff94ccffffe674ff510051e6ffffffffffffffffffffffffffffffff
r 5 5 ffcc0000b1ff94ffffffcc0063d9fffff3b125e6ffffffb1a3ffffffcc94fffff385e6940025ccffffffffffffffffffffffffffffffff
r 5 5 fff3000074ffa3f3fffff3003cbfffffffbf3cbfffffffe663ffffffff51ffffffa3bfcc0000a3ffffffffffffffffffffffffffffffff
r 5 5 ffff510025ffccccffffff512594ffffffd96385ffffffff3cffffffff51ffffffcc94f3000085f3ffffffffffffffffffffffffffffff
r 6 5 ffff940094ff743cccffb125f3ffff3c510025f300d9f3638500ffffbf637494ff74b1f3510085ffffffffffffffffffffffffffffffff
r 6 5 ffffbf2551ffb100b1ffe600d9ffff853c2500cc51a3ff943c51ccfff300b163f3b174ff850051f3ffffffffffffffffffffffffffffff
r 6 6 ffffd95100ffffd90094f3ffff25a3ffffffbf005100a3ff9474f3cc00f39494ffff3cd9e625e6d93cffffb10025d9ffffffffffffffffffffffffffffffffffffff
r 6 6 fffff37400ccfff33c63e6ffff7463fffffff300630063ffcc3ce6e625bfcc51ffff85a3ff25ccf33ce6ffd92500b1ffffffffffffffffffffffffffffffffffffff
r 7 5 850000008574f3ffb1d9ffffff85fffffff385ffffffb1ccffffff74fffffff374ffffffb1bfffffffffffffffffffffffffffffffffff
r 7 5 bf0000003c85e6ffe6a3ffffffa3e6ffffff74ffffffe694ffffffa3d9ffffff63ffffffe685ffffffffffffffffffffffffffffffffff
r 7 6 f300000000f3b1bfffff85ffffffffd9b1ffffffff85f3ffffffff74ffffffffd9a3ffffffff85e6ffffffff63ffffffffffffffffffffffffffffffffffffffffff
r 7 6 ff3c000000bfe685ffff85ffffffffff85ffffffffbfbfffffffff74ffffffffff74ffffffffbfb1ffffffff74f3ffffffffffffffffffffffffffffffffffffffff
r 8 5 b10000a3ff3ce6f325ff3cd9ff74ffd90063f3ffd9b15174ff63ffff51d900d9f363d9b1000085ffffffffffffffffffffffffffffffff
r 8 5 d9250074ff63ccff63cc74b1ff85f3f33c3cd9fff3a3853cf374f3ff94a351b1ff94a3d9250063f3ffffffffffffffffffffffffffffff
r 8 5 f3510051e6a394ffa394b174ffb1ccff7425b1ffffa3a325d9b1bfffcc639474ffcc63f351003cd9ffffffffffffffffffffffffffffff
r 8 5 ff850025ccd963f3d951e63cf3e694ffb10085ffffbfb125b1e685fff325cc3cf3e63cff850025b1ffffffffffffffffffffffffffffff
r 9 5 d9250085ff51d9f33ccc00ffff949400b1ff7494b100513ca3ffffcc00e6ffb100b1ff003cbfffffffffffffffffffffffffffffffffff
r 9 5 f3510051f394a3ff749451ccffcc516374ffb151d925256363fffff300bfffcc3c74ff512594ffffffffffffffffffffffffffffffffff
r 9 5 ff850025d9cc63ffb1519494ffff00a33cf3e600f351007400ffffff5185ffe6633cf3940074f3ffffffffffffffffffffffffffffffff
r 9 6 ffb10000b1fff33cf3d925f3cc51ffff51ccd900d9f33cccff85007400d9ffffff943cfffff39400d9ffcc0063d9ffffffffffffffffffffffffffffffffffffffff";
    static Set Get(double k) {
      int key = Math.Abs(k - 1) < 0.004 ? 0 : (int)Math.Round(k * 200); Set s; if (cache.TryGetValue(key, out s)) return s; s = new Set();
      if (key != 0) { s.H = (int)Math.Round(11 * k); for (int f = 0; f < 4; f++) s.F[f] = Render(Px * (float)k, s.H, f); cache[key] = s; return s; }
      s.H = 11; for (int f = 0; f < 4; f++) s.F[f] = new List<Tpl>();
      foreach (string line in Data.Split('\n')) {
        string[] a = line.Trim().Split(' '); if (a.Length < 4) continue; Tpl t = new Tpl(); t.Bold = a[0][0] == 'b'; t.C = a[1][0]; t.W = int.Parse(a[2], CultureInfo.InvariantCulture); t.P = new double[t.W * 11];
        for (int i = 0; i < t.P.Length; i++) t.P[i] = 255 - Convert.ToInt32(a[3].Substring(i * 2, 2), 16); s.F[a[0].Length > 1 ? a[0][1] - '0' : 0].Add(t);
      }
      cache[key] = s; return s;
    }
    // วาดตัวเลขด้วยฟอนต์ในเครื่อง ใช้เมื่อรายงานถูกย่อหรือขยายไม่เท่าเดิม
    public static List<Tpl> Render(float px, int H, int fy) {
      List<Tpl> res = new List<Tpl>(); int S = (int)(px * 2) + 16;
      foreach (FontStyle st in new FontStyle[] { FontStyle.Regular, FontStyle.Bold }) using (Font f = new Font("Angsana New", px, st, GraphicsUnit.Pixel)) {
        if (f.Name != "Angsana New") throw new StopException("เครื่องนี้ไม่มีฟอนต์ Angsana New จึงอ่านรายงานขนาดนี้ไม่ได้");
        int top = -1;
        foreach (char c in Chars) for (int q = 0; q < 4; q++) using (Bitmap b = new Bitmap(S, S, PixelFormat.Format32bppArgb)) using (Graphics g = Graphics.FromImage(b)) {
          g.Clear(Color.White); g.TextRenderingHint = System.Drawing.Text.TextRenderingHint.AntiAlias; g.DrawString(c.ToString(), f, Brushes.Black, 6 + q / 4f + 0.125f, 4 + fy / 4f + (fy > 0 ? 0.125f : 0), StringFormat.GenericTypographic); byte[] m = Gray(b);
          if (top < 0) for (int i = 0; i < m.Length; i++) if (m[i] < 200) { top = i / S; break; } // ตัวแรกคือ 0 ใช้เป็นขอบบนของทุกตัว
          int x0 = S, x1 = 0; for (int y = top; y < top + H && y < S; y++) for (int x = 0; x < S; x++) if (m[y * S + x] < 255) { x0 = Math.Min(x0, x); x1 = Math.Max(x1, x + 1); }
          Tpl t = new Tpl(); t.C = c; t.Bold = st == FontStyle.Bold; t.W = x1 - x0; t.P = new double[t.W * H]; for (int y = 0; y < H; y++) for (int x = 0; x < t.W; x++) t.P[y * t.W + x] = 255 - m[(top + y) * S + x0 + x]; res.Add(t);
        }
      }
      return res;
    }
    static byte[] Gray(Bitmap b) {
      byte[] g = new byte[b.Width * b.Height]; BitmapData d = b.LockBits(new Rectangle(0, 0, b.Width, b.Height), ImageLockMode.ReadOnly, PixelFormat.Format32bppArgb);
      try { int[] row = new int[b.Width]; for (int y = 0; y < b.Height; y++) { Marshal.Copy(new IntPtr(d.Scan0.ToInt64() + (long)y * d.Stride), row, 0, b.Width); for (int x = 0; x < b.Width; x++) g[y * b.Width + x] = (byte)((((row[x] >> 16) & 255) + ((row[x] >> 8) & 255) + (row[x] & 255)) / 3); } } finally { b.UnlockBits(d); }
      return g;
    }
    class Tok { public int L, R; }
    static List<Tok> Tokens(byte[] g, int W, int l, int r, int top, int H, double k) {
      List<Tok> res = new List<Tok>(); Tok cur = null;
      for (int x = l; x <= r; x++) for (int y = top; y < top + H; y++) if (g[y * W + x] < 200) { if (cur == null || x - cur.R > 8 * k) { cur = new Tok(); cur.L = x; res.Add(cur); } cur.R = x + 1; break; }
      return res;
    }
    // วางแบบตัวเลขไล่จากซ้ายไปขวาเทียบกับภาพทั้งก้อน จึงอ่านได้แม้ตัวเลขเบียดติดกัน
    class St { public int O; public Tpl T; public St Prev; public double Cost, Worst; public string S; public double[] Over; } // Over = หมึกของตัวก่อนที่ล้ำมา
    static readonly System.Text.RegularExpressions.Regex Form = new System.Text.RegularExpressions.Regex(@"^(\d{1,3}(,\d{3})*\.\d{2}|\d{2}/\d{2}/\d{4})$", System.Text.RegularExpressions.RegexOptions.Compiled);
    static bool Decode(double[] a, int N, int H, List<Tpl> L, bool bold, double k, out string text, out double err) {
      double total = 1; foreach (double v in a) total += v * v; double glyph = 0; int cnt = 0; foreach (Tpl t in L) if (t.Bold == bold && char.IsDigit(t.C)) { foreach (double v in t.P) glyph += v * v; cnt++; } glyph /= cnt;
      int gap = (int)Math.Ceiling(4 * k), lap = (int)Math.Ceiling(2 * k); List<St>[] at = new List<St>[N + 1]; double[] lead = new double[N + 1]; for (int x = 0; x < N; x++) { double c = 0; for (int y = 0; y < H; y++) c += a[y * N + x] * a[y * N + x]; lead[x + 1] = lead[x] + c; }
      St b1 = null, b2 = null; double c1 = 1e18, c2 = 1e18, bad = 1e18; for (int x = 0; x <= N; x++) at[x] = new List<St>();
      foreach (Tpl t in L) if (t.Bold == bold) for (int o = 0; o <= 4 && o + t.W <= N; o++) { St s = new St(); s.O = o; s.T = t; s.Cost = lead[o]; s.S = t.C.ToString(); Push(at[o], s, glyph); }
      double[] ink = new double[N * H], cum = new double[N + 1];
      for (int o = 0; o < N; o++) foreach (St s in at[o]) {
        int end = s.O + s.T.W; for (int x = o; x < N; x++) { double c = 0; for (int y = 0; y < H; y++) { double v = x < end ? s.T.P[y * s.T.W + x - o] : 0, p = s.Over != null && x - o < s.Over.Length / H ? s.Over[y * (s.Over.Length / H) + x - o] : 0; v = 255 - (255 - v) * (255 - p) / 255; ink[y * N + x] = v; double e = a[y * N + x] - v; c += e * e; } cum[x] = c; if (x >= end + gap && lead[N] - lead[x + 1] > glyph) break; }
        double sum = 0; for (int x = o; x < end; x++) sum += cum[x]; double w = Math.Max(s.Worst, 0); if (sum > glyph * 1.2) continue;
        double rest = lead[N] - lead[end]; if (rest < glyph * 0.1) { double c = s.Cost + sum + rest; if (!Form.IsMatch(s.S)) bad = Math.Min(bad, c); else if (b1 == null || c < c1) { if (b1 != null && b1.S != s.S) { b2 = b1; c2 = c1; } b1 = s; c1 = c; } else if (s.S != b1.S && c < c2) { b2 = s; c2 = c; } }
        double part = 0; for (int x = o; x < Math.Min(N, end + gap); x++) { // ตัวถัดไปเริ่มที่คอลัมน์ x
          if (x > o && x >= end - lap) {
            double cost = s.Cost + part + glyph * 0.03; if (part > glyph * 0.35) break; int ov = Math.Max(0, end - x); double[] over = null; if (ov > 0) { over = new double[ov * H]; for (int y = 0; y < H; y++) for (int i = 0; i < ov; i++) over[y * ov + i] = ink[y * N + x + i]; }
            foreach (Tpl t in L) if (t.Bold == bold && x + t.W <= N && x + t.W > end + 1) { St n = new St(); n.O = x; n.T = t; n.Prev = s; n.Cost = cost; n.S = s.S + t.C; n.Over = over; Push(at[x], n, glyph, a, N, H); }
          }
          part += cum[x];
        }
      }
      text = b1 == null ? "" : b1.S; err = b1 == null ? 9 : c1 / total; return b1 != null && err < 0.12 && c1 < bad && c2 - c1 > glyph * 0.08; // ต้องเป็นรูปแบบจำนวนเงินหรือวันที่ และชนะตัวเลขชุดอื่นชัดเจน
    }
    static void Push(List<St> l, St s, double glyph) { l.Add(s); }
    // เก็บเฉพาะทางเลือกที่ดีที่สุดของแต่ละตำแหน่ง โดยดูความพอดีของตัวที่กำลังวางประกอบ
    static void Push(List<St> l, St s, double glyph, double[] a, int N, int H) {
      double c = 0; int w = Math.Max(1, s.T.W - 1), ov = s.Over == null ? 0 : s.Over.Length / H; for (int x = 0; x < w && s.O + x < N; x++) for (int y = 0; y < H; y++) { double v = s.T.P[y * s.T.W + x]; if (x < ov) v = 255 - (255 - v) * (255 - s.Over[y * ov + x]) / 255; double e = a[y * N + s.O + x] - v; c += e * e; }
      if (c > glyph * 0.45) return; s.Worst = s.Cost + c; if (l.Count >= 14) { int m = 0; for (int i = 1; i < l.Count; i++) if (l[i].Worst > l[m].Worst) m = i; if (l[m].Worst <= s.Worst) return; l.RemoveAt(m); }
      l.Add(s);
    }
    static string Str(byte[] g, int W, Tok t, int top, Set set, bool bold, double k) {
      int H = set.H, N = t.R - t.L + 6; string best = null; double be = 9;
      for (int f = 0; f < 4 && be > 0.06; f++) for (int d = 0; d < 3; d++) { // แถวอาจคลาดขึ้นลง 1 พิกเซล
        int y0 = top + (d == 2 ? -1 : d); double[] a = new double[N * H]; for (int y = 0; y < H; y++) for (int x = 0; x < N; x++) { int X = t.L - 2 + x, Y = y0 + y; if (X >= 0 && X < W && Y >= 0 && Y * W + X < g.Length) a[y * N + x] = 255 - g[Y * W + X]; }
        string s; double e; if (Decode(a, N, H, set.F[f], bold, k, out s, out e) && e < be) { be = e; best = s; } if (be < 0.06) break;
      }
      if (best == null) throw new StopException("อ่านตัวเลขบางตัวในรายงานไม่ชัด"); return best;
    }
    static readonly double[] Right = new double[] { 200, 314, 451, 565, 680, 794, 908, 1046, 1159 }; // ขอบขวาของแต่ละช่อง (จากกว้างตาราง 1166)
    static decimal?[] Row(byte[] g, int W, List<Tok> toks, int skip, int left, double k, int top, Set set, bool bold) {
      decimal?[] v = new decimal?[9];
      for (int i = skip; i < toks.Count; i++) {
        double r = (toks[i].R - left) / k; int c = -1; for (int j = 0; j < 9; j++) if (Math.Abs(r - Right[j]) < 14) c = j;
        if (c < 0) { if (bold && r < 110) continue; throw new StopException("ตำแหน่งช่องในรายงานไม่ตรงกับที่รู้จัก"); }
        string s = Str(g, W, toks[i], top, set, bold, k); decimal d;
        if (!System.Text.RegularExpressions.Regex.IsMatch(s, @"^\d{1,3}(,\d{3})*\.\d{2}$") || !decimal.TryParse(s, NumberStyles.AllowThousands | NumberStyles.AllowDecimalPoint, CultureInfo.InvariantCulture, out d)) throw new StopException("รูปแบบตัวเลขในรายงานผิดปกติ: " + s);
        if (v[c].HasValue) throw new StopException("เจอตัวเลขซ้อนในช่องเดียวกัน"); v[c] = d;
      }
      return v;
    }
    public static Sales Read(Bitmap b) {
      byte[] g = Gray(b); int W = b.Width; List<int[]> lines = new List<int[]>();
      for (int y = 0; y < b.Height; y++) { int run = 0; for (int x = 0; x <= W; x++) { if (x < W && g[y * W + x] < 110) run++; else { if (run >= 700) lines.Add(new int[] { y, x - run, run }); run = 0; } } }
      int[] a1 = null, a2 = null, a3 = null; // ตารางมีเส้นนอน 3 เส้นยาวเท่ากัน
      for (int i = 0; i < lines.Count; i++) { List<int[]> same = lines.FindAll(delegate(int[] q) { return Math.Abs(q[1] - lines[i][1]) < 3 && Math.Abs(q[2] - lines[i][2]) < 3; }); for (int j = same.Count - 1; j > 0; j--) if (same[j][0] - same[j - 1][0] < 3) same.RemoveAt(j); if (same.Count == 3) { a1 = same[0]; a2 = same[1]; a3 = same[2]; break; } }
      if (a1 == null) throw new StopException("ยังไม่เห็นตารางรายงาน");
      double k = Math.Abs(a2[2] - 1166) <= 2 ? 1 : a2[2] / 1166.0; if (k < 0.85 || k > 2.2) throw new StopException("รายงานบนจอเล็กหรือใหญ่เกินไป ให้ตั้งเป็น Page Width และเปิดหน้าต่างเต็มจอ");
      Set set = Get(k); int H = set.H, left = a2[1], right = left + a2[2] - 1; List<int> tops = new List<int>(); int last = -99;
      for (int y = a2[0] + 1; y < a3[0]; y++) { bool ink = false; for (int x = left; x <= right; x++) if (g[y * W + x] < 200) { ink = true; break; } if (ink) { if (y - last > 1 && (y - a2[0] > 2 || g[(y + 1) * W + left] >= 200)) tops.Add(y); last = y; } }
      if (tops.Count < 2) throw new NoSale("รายงานไม่มียอดของวันที่เลือก"); if (tops.Count > 2) throw new StopException("รายงานมีมากกว่า 1 วัน");
      List<Tok> t1 = Tokens(g, W, left, right, tops[0], H, k), t2 = Tokens(g, W, left, right, tops[1], H, k); if (t1.Count == 0) throw new StopException("อ่านแถวข้อมูลไม่ได้");
      string ds = Str(g, W, t1[0], tops[0], set, false, k); DateTime dt; if (!Dates.TryParse(ds, out dt)) throw new StopException("อ่านวันที่ในรายงานไม่ได้: " + ds);
      decimal?[] r1 = Row(g, W, t1, 1, left, k, tops[0], set, false), r2 = Row(g, W, t2, 0, left, k, tops[1], set, true);
      for (int i = 0; i < 9; i++) if (r1[i] != r2[i]) throw new StopException("ยอดในแถววันที่ไม่ตรงกับ Grand Total");
      if (!r1[0].HasValue || !r1[8].HasValue) throw new StopException("ไม่เจอช่องมูลค่าสินค้าหรือมูลค่าสุทธิ");
      Sales s = new Sales(); s.Date = dt; s.Goods = r1[0].Value; s.Discount = r1[1] ?? 0; s.After = r1[2] ?? 0; s.Exempt = r1[3] ?? 0; s.PreTax = r1[4] ?? 0; s.Vat = r1[5] ?? 0; s.Incl = r1[6] ?? 0; s.Zero = r1[7] ?? 0; s.Net = r1[8].Value;
      if (s.Goods - s.Discount != s.After || Math.Abs(s.PreTax + s.Vat - s.Incl) > 0.01m || Math.Abs(s.Exempt + s.Incl + s.Zero - s.Net) > 0.01m) throw new StopException("ตัวเลขในรายงานบวกลบไม่ลงตัว จึงไม่ใช้");
      int bx = Math.Max(0, left - (int)(58 * k)), by = Math.Max(0, a1[0] - (int)(188 * k)); s.Page = Rectangle.Intersect(new Rectangle(bx, by, (int)(1280 * k), a3[0] + 20 - by), new Rectangle(0, 0, b.Width, b.Height)); return s;
    }
  }

  public static class Dates {
    static readonly string[] D = new string[] { "อาทิตย์", "จันทร์", "อังคาร", "พุธ", "พฤหัสบดี", "ศุกร์", "เสาร์" }, M = new string[] { "ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค." };
        public static string Pos(DateTime d) { return d.Day.ToString("00", CultureInfo.InvariantCulture) + "/" + d.Month.ToString("00", CultureInfo.InvariantCulture) + "/" + (d.Year + 543).ToString(CultureInfo.InvariantCulture); }
    public static string Thai(DateTime d) { return "วัน" + D[(int)d.DayOfWeek] + "ที่ " + d.Day + " " + M[d.Month - 1] + " " + (d.Year + 543).ToString(CultureInfo.InvariantCulture); }
    public static bool TryParse(string s, out DateTime d) {
      d = DateTime.MinValue; System.Text.RegularExpressions.Match m = System.Text.RegularExpressions.Regex.Match(s ?? "", @"^\s*(\d{1,2})/(\d{1,2})/(\d{4})\s*$"); if (!m.Success) return false;
      int y = int.Parse(m.Groups[3].Value, CultureInfo.InvariantCulture); if (y > 2400) y -= 543; try { d = new DateTime(y, int.Parse(m.Groups[2].Value, CultureInfo.InvariantCulture), int.Parse(m.Groups[1].Value, CultureInfo.InvariantCulture)); return true; } catch (ArgumentOutOfRangeException) { return false; }
    }
  }

  // ---------- ส่วนที่แตะเครื่องจริง ----------
  public class Ui {
    [StructLayout(LayoutKind.Sequential)] struct RECT { public int L, T, R, B; }
    [DllImport("user32.dll")] static extern bool SetCursorPos(int x, int y);
    [DllImport("user32.dll")] static extern void mouse_event(uint f, uint x, uint y, uint d, UIntPtr e);
    [DllImport("user32.dll")] static extern short GetAsyncKeyState(int k);
    [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
    [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr h, int c);
    [DllImport("user32.dll")] static extern bool IsWindowEnabled(IntPtr h);
    [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out RECT r);
    protected IntPtr main;
    public virtual void Move(Point p) { SetCursorPos(p.X, p.Y); }
    public virtual void Click() { mouse_event(2, 0, 0, 0, UIntPtr.Zero); Thread.Sleep(40); mouse_event(4, 0, 0, 0, UIntPtr.Zero); }
    public virtual Point Pos() { return Cursor.Position; }
    public virtual bool Esc() { return (GetAsyncKeyState(27) & 0x8000) != 0; }
    public virtual void Sleep(int ms) { Thread.Sleep(ms); }
    // มีคนกดปุ่มคีย์บอร์ด (รวมเครื่องยิงบาร์โค้ด) หรือคลิกเมาส์ ตั้งแต่ถามครั้งก่อนไหม
    public virtual bool Typed(bool mouseToo) { bool hit = false; for (int k = mouseToo ? 1 : 8; k < 255; k++) if (k != 27 && GetAsyncKeyState(k) != 0) hit = true; return hit; }
    public virtual bool InFront() { return GetForegroundWindow() == main; }
    public virtual void Reset() { ShowWindow(main, 6); Thread.Sleep(400); Front(); } // ย่อแล้วขยาย เมนูที่ค้างอยู่จะปิด
    public virtual bool Enabled() { return IsWindowEnabled(main); }
    public virtual Rectangle Main() { RECT r; GetWindowRect(main, out r); return Rectangle.Intersect(Rectangle.FromLTRB(r.L, r.T, r.R, r.B), Screen.FromHandle(main).WorkingArea); }
    public virtual Bitmap Grab() { Rectangle r = Main(); Bitmap b = new Bitmap(r.Width, r.Height, PixelFormat.Format32bppArgb); using (Graphics g = Graphics.FromImage(b)) g.CopyFromScreen(r.X, r.Y, 0, 0, r.Size); return b; }
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    protected void Front() {
      ShowWindow(main, 3); SetForegroundWindow(main); Thread.Sleep(600); if (GetForegroundWindow() == main) return;
      ShowWindow(main, 6); Thread.Sleep(300); ShowWindow(main, 3); Thread.Sleep(800); // Windows บางครั้งไม่ให้โปรแกรมเบื้องหลังดึงหน้าต่างขึ้นมา
      if (GetForegroundWindow() != main) throw new NotReady("เรียกหน้าต่าง Sea & Hill ขึ้นมาไม่ได้ จออาจล็อกอยู่");
    }
#if TEST
    public virtual void Open() { }
    public virtual Rectangle Find(string name, string id, string under) { return Rectangle.Empty; }
    public virtual bool Over(Point p, string name, string id) { return false; }
    public virtual string Edit(string under) { return null; }
    public virtual void CloseDialog(string name) { }
#else
    AutomationElement root; int pid;
    public virtual void CloseDialog(string name) { // ปิดหน้าต่างเลือกวันที่ที่ค้างอยู่ จะได้ไม่ขวางคนขาย
      try { AutomationElement e = root == null ? null : root.FindFirst(TreeScope.Descendants, new AndCondition(new PropertyCondition(AutomationElement.NameProperty, name), new PropertyCondition(AutomationElement.ControlTypeProperty, ControlType.Window))); object p; if (e != null && e.TryGetCurrentPattern(WindowPattern.Pattern, out p)) ((WindowPattern)p).Close(); }
      catch (ElementNotAvailableException) { } catch (InvalidOperationException) { }
    }
    public virtual void Open() {
      AutomationElement hit = null; int n = 0;
      foreach (AutomationElement w in AutomationElement.RootElement.FindAll(TreeScope.Children, Condition.TrueCondition)) try { if (w.Current.Name.Contains("Sea And Hill POS")) { hit = w; n++; } } catch (ElementNotAvailableException) { }
      if (hit == null) throw new NotReady("ไม่เจอ Sea & Hill ให้เปิดโปรแกรมและล็อกอินไว้ก่อน"); if (n > 1) throw new StopException("เปิด Sea & Hill ไว้ " + n + " หน้าต่าง ให้เหลือหน้าต่างเดียว");
      root = hit; pid = hit.Current.ProcessId; main = new IntPtr(hit.Current.NativeWindowHandle); if (!Enabled()) throw new NotReady("ใน Sea & Hill มีหน้าต่างอื่นเปิดค้างอยู่ ให้ปิดก่อน"); Front();
    }
    static Condition Is(string name, string id) { return id != null ? new PropertyCondition(AutomationElement.AutomationIdProperty, id) : new PropertyCondition(AutomationElement.NameProperty, name); }
    AutomationElement Scope(string under) { return under == null ? root : root.FindFirst(TreeScope.Descendants, new AndCondition(new PropertyCondition(AutomationElement.NameProperty, under), new PropertyCondition(AutomationElement.ControlTypeProperty, ControlType.Pane))); }
    public virtual Rectangle Find(string name, string id, string under) {
      try { AutomationElement s = Scope(under), e = s == null ? null : s.FindFirst(TreeScope.Descendants, Is(name, id)); if (e == null) return Rectangle.Empty; System.Windows.Rect r = e.Current.BoundingRectangle; return r.IsEmpty || double.IsInfinity(r.X) ? Rectangle.Empty : new Rectangle((int)r.X, (int)r.Y, (int)r.Width, (int)r.Height); } catch (ElementNotAvailableException) { return Rectangle.Empty; }
    }
    public virtual bool Over(Point p, string name, string id) {
      try { AutomationElement e = AutomationElement.FromPoint(new System.Windows.Point(p.X, p.Y)); return e != null && e.Current.ProcessId == pid && (id != null ? e.Current.AutomationId == id : e.Current.Name == name); } catch (ElementNotAvailableException) { return false; }
    }
    public virtual string Edit(string under) {
      try {
        AutomationElement s = Scope(under); if (s == null) return null;
        foreach (AutomationElement e in s.FindAll(TreeScope.Descendants, new PropertyCondition(AutomationElement.ControlTypeProperty, ControlType.Edit))) {
          object v; string t = e.TryGetCurrentPattern(ValuePattern.Pattern, out v) ? ((ValuePattern)v).Current.Value : null; DateTime d; if (Dates.TryParse(t, out d)) return t; if (Dates.TryParse(e.Current.Name, out d)) return e.Current.Name;
        }
        return null;
      } catch (ElementNotAvailableException) { return null; }
    }
#endif
  }

  // ---------- ขั้นตอนตามที่ Boss บันทึกไว้ ----------
  public class Bot {
    const string Report = "4.14.2.รายงานสรุปยอดขายสินค้า-สรุปตามวันที่";
    Ui u; Action<string> log; Point put; bool watch, front = true; public int LoadMs = 90000, StillMs = 3000, UsedMs = 20000, PauseMaxMs = 900000; public Bitmap LastShot;
    public Bot(Ui ui, Action<string> logger) { u = ui; log = logger; }
    void Check() {
      if (u.Esc()) throw new UserStop("กด Esc หยุดแล้ว"); if (!watch) return;
      if (u.Typed(false)) throw new Nudge(true); Point p = u.Pos(); if (Math.Abs(p.X - put.X) > 12 || Math.Abs(p.Y - put.Y) > 12) throw new Nudge(false);
    }
    // รอจนเมาส์นิ่ง: แค่เผลอโดนเมาส์รอ 3 วินาที ถ้าคลิกหรือพิมพ์ด้วยแปลว่าใช้เครื่องอยู่ รอ 20 วินาที
    int paused; void Pause(bool used) {
      log("พักไว้ก่อน มีคนใช้เครื่อง เดี๋ยวทำต่อเอง"); Point p = u.Pos(); int still = 0, beat = 0; u.Typed(true);
      while (still < (used ? UsedMs : StillMs)) {
        if (u.Esc()) throw new UserStop("กด Esc หยุดแล้ว"); u.Sleep(100); still += 100; paused += 100; beat += 100;
        Point q = u.Pos(); if (Math.Abs(q.X - p.X) > 5 || Math.Abs(q.Y - p.Y) > 5) { p = q; still = 0; } if (u.Typed(true)) { used = true; still = 0; }
        if (paused >= PauseMaxMs) throw new UserStop("มีคนใช้เครื่องต่อเนื่อง จะลองใหม่รอบหน้า"); if (beat >= 10000) { beat = 0; log("พักอยู่ รอเครื่องว่าง"); }
      }
      log("เครื่องว่างแล้ว ทำต่อ");
    }
    void Wait(int ms) { for (int t = 0; t < ms; t += 50) { Check(); u.Sleep(50); } Check(); }
    void MoveTo(Point p) { Check(); watch = false; u.Move(p); u.Sleep(60); put = u.Pos(); watch = true; }
    static Point Mid(Rectangle r) { return new Point(r.X + r.Width / 2, r.Y + r.Height / 2); }
    // รอจนใต้จุดนั้นคือปุ่มที่ต้องการจริง ลองตำแหน่งที่บันทึกไว้ก่อน (เร็ว) แล้วค่อยค้นด้วยชื่อ
    Point Locate(string name, string id, string under, Point? hint, int ms, string say) {
      for (int t = 0; ; t += 400) {
        if (hint.HasValue && u.Over(hint.Value, name, id)) return hint.Value;
        Rectangle r = u.Find(name, id, under); if (r.Width > 0) { Point p = Mid(r); if (u.Over(p, name, id)) return p; }
        if (t >= ms) throw new StopException("ไม่เจอ" + say + " จึงไม่คลิก"); Wait(400);
      }
    }
    void Press(Point p, string name, string id, string say, bool free = false) { MoveTo(p); Wait(150); if (!u.Over(p, name, id)) throw new StopException("ตำแหน่ง" + say + "เปลี่ยนไป จึงไม่คลิก"); Check(); u.Click(); if (free) watch = false; Wait(400); }
    DateTime ReadDate(string pane) { for (int i = 0; i < 12; i++) { DateTime d; if (Dates.TryParse(u.Edit(pane), out d)) return d; Wait(300); } throw new StopException("อ่านช่อง \"" + pane + "\" ไม่ได้"); }
    void SetDate(string pane, DateTime want) {
      int fix = 0;
      for (int tries = 0; tries < 3; tries++) {
        DateTime cur = ReadDate(pane); if (cur == want) return; if (tries > 0) { int off = (want - cur).Days; if (off % 7 != 0 || Math.Abs(off) > 14) break; fix += off / 7; }
        Point ic = Locate(null, "_iconSearch", pane, null, 5000, "ปุ่มปฏิทิน"); Press(ic, null, "_iconSearch", "ปุ่มปฏิทิน");
        Rectangle c = Rectangle.Empty; for (int i = 0; i < 20 && c.Width == 0; i++) { c = u.Find(null, "monthCalendar1", null); if (c.Width == 0) Wait(250); } if (c.Width == 0) throw new StopException("ปฏิทินไม่เปิด");
        double kx = c.Width / 200.0, ky = c.Height / 162.0; DateTime m = new DateTime(cur.Year, cur.Month, 1), wm = new DateTime(want.Year, want.Month, 1);
        if (wm == m.AddMonths(-1)) { Press(new Point(c.X + (int)(12 * kx), c.Y + (int)(19 * ky)), null, "monthCalendar1", "ปุ่มเดือนก่อน"); Wait(700); m = wm; } else if (wm == m.AddMonths(1)) { Press(new Point(c.X + (int)(187 * kx), c.Y + (int)(19 * ky)), null, "monthCalendar1", "ปุ่มเดือนถัดไป"); Wait(700); m = wm; } else if (wm != m) throw new StopException("วันที่อยู่ไกลเกินเดือนก่อน");
        int idx = (want - m.AddDays(-(((int)m.DayOfWeek + 6) % 7))).Days, row = idx / 7 + fix, col = idx % 7; if (row < 0 || row > 5) break;
        Press(new Point(c.X + (int)((36 + 24.1 * col) * kx), c.Y + (int)((57.7 + 15 * row) * ky)), null, "monthCalendar1", "วันที่ในปฏิทิน"); Wait(500);
      }
      if (ReadDate(pane) != want) throw new StopException("เลือกวันที่ในปฏิทินไม่ตรง จึงไม่ประมวลผล");
    }
    void CloseDialog() { watch = false; if (dialog) try { u.CloseDialog("รายงานสรุปยอดขายสินค้า-สรุปตามวันที่"); } catch (Exception) { } dialog = false; }
    public Sales Run(DateTime want) {
      bool again = false, retried = false;
      for (; ; ) {
        try { return Go(want, again); }
        catch (Nudge e) { CloseDialog(); Pause(e.Used); }
        catch (StopException e) { CloseDialog(); if (retried || LastShot != null || e is UserStop || e is NotReady || e is NoSale) throw; retried = true; log("สะดุด (" + e.Message + ") ลองใหม่อีกครั้ง"); u.Sleep(1500); }
        catch (Exception) { CloseDialog(); throw; }
        again = true;
      }
    }
    bool dialog;
    Sales Go(DateTime want, bool again) {
      log("เปิดหน้าต่าง Sea & Hill"); u.Open(); if (again) u.Reset(); Rectangle w = u.Main(); put = u.Pos(); u.Typed(true); watch = true;
      Func<int, int, Point?> at = delegate(int x, int y) { return new Point(w.X + x, w.Y + y); };
      log("เปิดเมนู 4.ขาย"); Press(Locate("4.ขาย", null, null, at(187, 32), 5000, "เมนู 4.ขาย"), "4.ขาย", null, "เมนู 4.ขาย");
      Point s = Locate("4.14.รายงานสรุป", null, null, at(263, 363), 5000, "เมนู 4.14"); MoveTo(s); Wait(700); // ชี้ค้างให้เมนูย่อยเปิดเอง
      log("เลือกรายงาน 4.14.2"); Point r = Locate(Report, null, null, at(523, 387), 8000, "รายงาน 4.14.2"); Press(r, Report, null, "รายงาน 4.14.2");
      dialog = true; Locate(null, "_processButton", null, null, 20000, "หน้าต่างเลือกวันที่");
      log("ตั้งวันที่ " + Dates.Pos(want)); SetDate("จากวันที่:", want); SetDate("ถึงวันที่:", want);
      if (ReadDate("จากวันที่:") != want || ReadDate("ถึงวันที่:") != want) throw new StopException("วันที่ไม่ตรง จึงไม่ประมวลผล");
      log("กด Process"); Press(Locate(null, "_processButton", null, null, 5000, "ปุ่ม Process"), null, "_processButton", "ปุ่ม Process", true); dialog = false; // กดแล้วไม่ต้องใช้เมาส์อีก
      MoveTo(new Point(w.Right - 4, w.Bottom - 60)); watch = false; log("รอรายงาน ขยับเมาส์ได้"); Sales last = null; string why = ""; bool none = false;
      for (int t = 0; t < LoadMs; t += 1500) { // ต้องอ่านได้เหมือนกัน 2 ครั้งติดกัน และวันที่ในรายงานต้องตรง
        Wait(1500);
        if (!u.InFront()) { // มีหน้าต่างอื่นบังรายงาน รอเครื่องว่างแล้วดึงกลับมา ไม่นับเวลารอ
          if (!front) { u.Typed(true); Pause(true); try { u.Reset(); } catch (NotReady) { } front = true; } else { front = false; log("มีหน้าต่างอื่นบังรายงาน"); } t -= 1500; continue;
        }
        front = true; if (LastShot != null) LastShot.Dispose(); LastShot = u.Grab();
        try { Sales x = Reader.Read(LastShot); none = false; if (x.Date != want) { why = "รายงานบนจอเป็นวันที่ " + Dates.Pos(x.Date); last = null; continue; } if (x.Same(last)) { Close(w); return x; } last = x; } catch (StopException e) { if (e is UserStop) throw; none = e is NoSale; why = e.Message; last = null; }
      }
      if (none) { Close(w); throw new NoSale(why); } throw new StopException("รอรายงานแล้วใช้ไม่ได้: " + why);
    }
    void Close(Rectangle w) { try { Point p = new Point(w.X + 947, w.Y + 102); if (u.Over(p, "ปิดหน้าจอ", null)) Press(p, "ปิดหน้าจอ", null, "ปุ่มปิดหน้าจอ"); } catch (StopException) { } finally { watch = false; } }
  }

  // ---------- ตัวรันแบบไม่มีหน้าต่าง: แอปหลักเรียกแล้วอ่านผลทีละบรรทัด (JSON) ----------
  public static class Pull {
    [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
    static StreamWriter o;
    static string Q(string s) { StringBuilder b = new StringBuilder("\""); foreach (char c in s ?? "") { if (c == '"' || c == '\\') b.Append('\\').Append(c); else if (c < 32) b.Append(' '); else b.Append(c); } return b.Append('"').ToString(); }
    static string M(decimal d) { return d.ToString("0.00", CultureInfo.InvariantCulture); }
    public static int Run(string day, string dir) {
      o = new StreamWriter(Console.OpenStandardOutput(), new UTF8Encoding(false)); o.AutoFlush = true; Bot bot = null;
      try {
        try { SetProcessDPIAware(); } catch (EntryPointNotFoundException) { }
        DateTime d = DateTime.ParseExact(day, "yyyy-MM-dd", CultureInfo.InvariantCulture); bot = new Bot(new Ui(), delegate(string s) { o.WriteLine("{\"t\":\"stage\",\"msg\":" + Q(s) + "}"); });
        Sales r = bot.Run(d); string png = Save(bot, dir, "sales-" + day, r.Page);
        o.WriteLine("{\"t\":\"ok\",\"date\":" + Q(r.Date.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture)) + ",\"goods\":" + M(r.Goods) + ",\"discount\":" + M(r.Discount) + ",\"net\":" + M(r.Net) + ",\"image\":" + Q(png) + "}"); return 0;
      } catch (StopException e) { Fail(e is UserStop ? "user" : e is NotReady ? "notready" : e is NoSale ? "nosale" : "stop", e.Message, bot, dir, day); return 1; }
      catch (Exception e) { Fail("stop", "ข้อผิดพลาด " + e.GetType().Name + ": " + e.Message, bot, dir, day); return 1; }
    }
    static void Fail(string kind, string msg, Bot b, string dir, string day) { string png = ""; try { if (kind != "user" && b != null && b.LastShot != null) png = Save(b, dir, "error-" + day, new Rectangle(0, 0, b.LastShot.Width, b.LastShot.Height)); } catch (Exception) { } o.WriteLine("{\"t\":\"err\",\"kind\":" + Q(kind) + ",\"msg\":" + Q(msg) + ",\"image\":" + Q(png) + "}"); }
    static string Save(Bot b, string dir, string name, Rectangle r) { Directory.CreateDirectory(dir); string f = Path.Combine(dir, name + "-" + DateTime.Now.ToString("HHmmss", CultureInfo.InvariantCulture) + ".png"); using (Bitmap c = b.LastShot.Clone(r, PixelFormat.Format24bppRgb)) c.Save(f, ImageFormat.Png); return f; }
  }
}
