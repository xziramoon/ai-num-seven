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
    class Set { public int H; public List<Tpl> L = new List<Tpl>(); }
    const float Px = 16.7f; const string Chars = "0123456789,./"; static readonly Dictionary<int, Set> cache = new Dictionary<int, Set>();
    const string Data = @"b , 2 ffffffffffffffffffffffff633c6300ff94ccccffff
b . 2 ffffffffffffffffffffffff3c853c85ffffffffffff
b . 2 ffffffffffffffffffffffff853c853cffffffffffff
b 0 5 f3510085ff743cf300cc0094ff00940094ff00510094ff00510094ff00947451f300ccf3510085ffffffffffffffffffffffffffffffff
b 0 5 ff850051f3b100f33c946351ff51515151ff51005151ff51006351ff5151b100f33c94ff850051f3ffffffffffffffffffffffffffffff
b 1 4 bf7463ff000051ffff0051ffff0051ffff0051ffff0051fff3003cff00000051ffffffffffffffffffffffff
b 1 4 e6a33ccc510000ccff9400ccff9400ccff9400ccff9400ccff8500bf51000000ffffffffffffffffffffffff
b 1 5 f3b16394ff94000094ffffcc0094ffffcc0094ffffcc0094ffffcc0094ffffbf0085ff9400000094ffffffffffffffffffffffffffffff
b 2 5 d9250085ff85ff6300d9ffff9400e6ffff8551fffff33cf3ffff94d9f394cc000000a325000000ccffffffffffffffffffffffffffffff
b 3 5 d9250085ff74ff6300fffff33c00ffff510094ffffe66300ccfffff30094ffffff51cc2594ccbfffffffffffffffffffffffffffffffff
b 3 5 f3510051f385f3a300ccffff7400d9ff940051fffff3940094ffffff5151ffffff94942574ccb1ffffffffffffffffffffffffffffffff
b 3 5 ff850025d9b1ccd90094ffffb100a3ffcc0000f3ffffb10051ffffff9400ffffffcc517451bfb1f3ffffffffffffffffffffffffffffff
b 4 5 ffffff6394ffffa30094ffd9940094f394cc0094a3f3cc00940000000000ffffcc0094ffffcc0094ffffffffffffffffffffffffffffff
b 4 5 ffffffa351ffffd90051fff3b10051ff94f30051bfd9ff00515100000000ffffff0051ffffff0051ffffffffffffffffffffffffffffff
b 5 5 ff7400003cff25000085e6b1ffffffa3002594ff6300000074ffffd96300ffffffe66374000074f3ffffffffffffffffffffffffffffff
b 6 5 ffffb13c51ff7400a3f3a300ccffff25000025d90085d900740085ff00515125f300a3d90000a3ffffffffffffffffffffffffffffffff
b 6 5 ffffcc6300ffb10085e6d90094ffff74002500b1513cf32525513cff51009400e63c63f33c0085f3ffffffffffffffffffffffffffffff
b 6 5 ffffe67400ffd90051d9f32551ffffb1002500859400f363009400f39400cc00b18500ff740051e6ffffffffffffffffffffffffffffff
b 7 5 a3000000005100000063ffffff74b1ffffff00f3ffffd93cffffff94a3ffffff3cd9ffffe625ffffffffffffffffffffffffffffffffff
b 8 5 d9250051d9003cff3c940025f351b185002585fff3943c00bf3cccf3005100a3f3007494000063f3ffffffffffffffffffffffffffffff
b 8 5 f3510025bf6300f385515100d99474bf000051ffff947400858594ff3c005163ff3c25bf25003cd9ffffffffffffffffffffffffffffff
b 9 5 f33c00b1ff7485cc00e60094ff00940051ff00518500510085ffff7400e6d96300d9ff0074e6ffffffffffffffffffffffffffffffffff
r , 2 ffffffffffffffffffffffffffff743cf37463b1ffff
r . 2 ffffffffffffffffffffffffffff7494ffffffffffff
r . 2 ffffffffffffffffffffffffffffb151ffffffffffff
r / 3 ffffb1fff3b1ffb1f3ffb1fff3b1ffb1f3ffb1ffffb1ffffffffffffffffffffff
r / 3 ffffb1ffffa3ffe6bfffb1ffffa3ffe6bfffb1ffffa3ffffffffffffffffffffff
r 0 5 f35100b1ff74a3f33cd900f3ffa39400ffffcc5100ffffcc5100f3ff949494a3f325ccf35100b1ffffffffffffffffffffffffffffffff
r 0 5 ff850074ffb163ff74a363bfffd95151ccffff0051ccffff0063bfffcc51cc63ff6394ff850074ffffffffffffffffffffffffffffffff
r 1 3 b125ffd900ffff00ffff00ffff00ffff00fff300f3000000ffffffffffffffffff
r 1 3 cc51ccb13cccff51ccff51ccff51ccff51ccff3cbf000000ffffffffffffffffff
r 1 4 e67494ffb18594ffff9494ffff9494ffff9494ffff9494ffff8585ff51000094ffffffffffffffffffffffff
r 2 4 850025d974ffa325fffff300ffffd985ffff85f3ffbfd9ffbfd9ffff00000000ffffffffffffffffffffffff
r 2 5 b10000b1ff63f3d900e6ffffff3cd9ffffff51ffffffa3d9ffffd9bfffffd9bfffffff3c000000b1ffffffffffffffffffffffffffffff
r 2 5 f3510051f3b1b1ff6374ffffffbf63ffffffa3bffffff385ffffffa3f3ffffa3f3ffffb100000025ffffffffffffffffffffffffffffff
r 3 4 d92500b174f3b151fff37494ff5100ccffffcc25ffffff51ffffe651000051d9ffffffffffffffffffffffff
r 3 5 f3510085ff94d9e600ffffffa351ffff940094ffffffe63cccffffff9494fffff363e6630025bfffffffffffffffffffffffffffffffff
r 3 5 ff850051f3cca3f33cccffffcc25f3ffcc0063f3fffff37494ffffffcc51ffffff94b1a3000094ffffffffffffffffffffffffffffffff
r 4 5 fffff325ffffffa300ffffbfd900fff3a3ff00ff94ffff00ff0000000000ffffff00ffffffff00ffffffffffffffffffffffffffffffff
r 4 5 ffffff63ccffffbf25ccffe6b151ccff94ff51ccb1e6ff51cc5100000000ffffff51ccffffff51ccffffffffffffffffffffffffffffff
r 5 4 ff510025ccccffff512594ffffd96385ffffff3cffffff51ffffcc94000085f3ffffffffffffffffffffffff
r 5 5 ffcc0000b1ff94ffffffcc0063d9fffff3b125e6ffffffb1a3ffffffcc94fffff385e6940025ccffffffffffffffffffffffffffffffff
r 6 5 ffff940094ff743cccffb125f3ffff3c510025f300d9f3638500ffffbf637494ff74b1f3510085ffffffffffffffffffffffffffffffff
r 6 5 ffffbf2551ffb100b1ffe600d9ffff853c2500cc51a3ff943c51ccfff300b163f3b174ff850051f3ffffffffffffffffffffffffffffff
r 6 5 ffffd95100ffd90094f3ff25a3ffffbf005100a39474f3cc009494ffff3ce625e6d93cffb10025d9ffffffffffffffffffffffffffffff
r 7 5 bf0000003c85e6ffe6a3ffffffa3e6ffffff74ffffffe694ffffffa3d9ffffff63ffffffe685ffffffffffffffffffffffffffffffffff
r 8 5 d9250074ff63ccff63cc74b1ff85f3f33c3cd9fff3a3853cf374f3ff94a351b1ff94a3d9250063f3ffffffffffffffffffffffffffffff
r 8 5 f3510051e6a394ffa394b174ffb1ccff7425b1ffffa3a325d9b1bfffcc639474ffcc63f351003cd9ffffffffffffffffffffffffffffff
r 9 5 d9250085ff51d9f33ccc00ffff949400b1ff7494b100513ca3ffffcc00e6ffb100b1ff003cbfffffffffffffffffffffffffffffffffff
r 9 5 ff850025d9cc63ffb1519494ffff00a33cf3e600f351007400ffffff5185ffe6633cf3940074f3ffffffffffffffffffffffffffffffff";
    static Set Get(double k) {
      int key = Math.Abs(k - 1) < 0.004 ? 0 : (int)Math.Round(k * 200); Set s; if (cache.TryGetValue(key, out s)) return s; s = new Set();
      if (key != 0) { s.H = (int)Math.Round(11 * k); s.L = Render(Px * (float)k, s.H); cache[key] = s; return s; }
      s.H = 11;
      foreach (string line in Data.Split('\n')) {
        string[] a = line.Trim().Split(' '); if (a.Length < 4) continue; Tpl t = new Tpl(); t.Bold = a[0] == "b"; t.C = a[1][0]; t.W = int.Parse(a[2], CultureInfo.InvariantCulture); t.P = new double[t.W * 11];
        for (int i = 0; i < t.P.Length; i++) t.P[i] = 255 - Convert.ToInt32(a[3].Substring(i * 2, 2), 16); s.L.Add(t);
      }
      cache[key] = s; return s;
    }
    // วาดตัวเลขด้วยฟอนต์ในเครื่อง ใช้เมื่อรายงานถูกย่อหรือขยายไม่เท่าเดิม
    public static List<Tpl> Render(float px, int H) {
      List<Tpl> res = new List<Tpl>(); int S = (int)(px * 2) + 16;
      foreach (FontStyle st in new FontStyle[] { FontStyle.Regular, FontStyle.Bold }) using (Font f = new Font("Angsana New", px, st, GraphicsUnit.Pixel)) {
        if (f.Name != "Angsana New") throw new StopException("เครื่องนี้ไม่มีฟอนต์ Angsana New จึงอ่านรายงานขนาดนี้ไม่ได้");
        int top = -1;
        foreach (char c in Chars) for (int q = 0; q < 4; q++) using (Bitmap b = new Bitmap(S, S, PixelFormat.Format32bppArgb)) using (Graphics g = Graphics.FromImage(b)) {
          g.Clear(Color.White); g.TextRenderingHint = System.Drawing.Text.TextRenderingHint.AntiAlias; g.DrawString(c.ToString(), f, Brushes.Black, 6 + q / 4f + 0.125f, 4, StringFormat.GenericTypographic); byte[] m = Gray(b);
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
    class Hit { public string S = "?"; public double E = 9, Next = 9; public void Add(string s, double e) { if (s == S) { if (e < E) E = e; } else if (e < E) { Next = E; E = e; S = s; } else if (e < Next) Next = e; } public bool Ok { get { return E < 0.33 && Next - E > 0.1; } } }
    // เทียบหมึกในช่วง [x0,x1) กับแบบ 1 ตัว ถ้าไม่ลงตัวลองแบบ 2 ตัวที่เบียดติดกัน
    static Hit Match(byte[] g, int W, int x0, int x1, int top, Set set, bool bold) {
      int H = set.H, w = x1 - x0, N = w + 2; double[] a = new double[N * H]; double na = 1; for (int y = 0; y < H; y++) for (int x = 0; x < w; x++) { int yy = top + y; double v = yy * W + x0 + x < g.Length && yy >= 0 ? 255 - g[yy * W + x0 + x] : 0; a[y * N + x + 1] = v; na += v * v; }
      Hit h = new Hit(); foreach (Tpl t in set.L) if (t.Bold == bold) for (int o = -2; o <= 3; o++) h.Add(t.C.ToString(), Err(a, N, H, na, t, o, null, 0, h.Next)); if (h.Ok) return h;
      Hit p = new Hit(); if (w < 6 * H / 11) return h;
      foreach (Tpl t in set.L) if (t.Bold == bold && t.W < w + 1) for (int o = -1; o <= 2; o++) foreach (Tpl t2 in set.L) if (t2.Bold == bold && o + t.W + t2.W >= w - 1) for (int o2 = N - t2.W - 1; o2 <= N - t2.W + 2; o2++) if (o2 >= o + t.W - 3 && o2 > o) p.Add(t.C.ToString() + t2.C, Err(a, N, H, na, t, o, t2, o2, p.Next));
      return p.Ok ? p : h.E <= p.E ? h : p;
    }
    static double Err(double[] a, int N, int H, double na, Tpl t, int o, Tpl t2, int o2, double limit) {
      double s = 0, max = limit * limit * na;
      for (int y = 0; y < H; y++) {
        for (int x = 0; x < N; x++) { int i = x - o, j = x - o2; double v = i >= 0 && i < t.W ? t.P[y * t.W + i] : 0; if (t2 != null && j >= 0 && j < t2.W) v = Math.Min(255, v + t2.P[y * t2.W + j]); double e = a[y * N + x] - v; if ((x == 0 || x == N - 1) && v <= 56) e = 0; s += e * e; } // คอลัมน์ขอบที่จางไม่นับ
        for (int i = 0; i < t.W; i++) if (i + o < 0 || i + o >= N) { double v = t.P[y * t.W + i]; if (v > 56) s += v * v; }
        if (t2 != null) for (int i = 0; i < t2.W; i++) if (i + o2 < 0 || i + o2 >= N) { double v = t2.P[y * t2.W + i]; if (v > 56) s += v * v; }
        if (s > max) return 9;
      }
      return Math.Sqrt(s / na);
    }
    class Tok { public int L, R; public List<int[]> G = new List<int[]>(); }
    static List<Tok> Tokens(byte[] g, int W, int l, int r, int top, int H, double k) {
      List<Tok> res = new List<Tok>(); int s = -1; Tok cur = null;
      for (int x = l; x <= r + 1; x++) {
        bool ink = false; if (x <= r) for (int y = top; y < top + H; y++) if (g[y * W + x] < 200) { ink = true; break; }
        if (ink && s < 0) s = x; if (!ink && s >= 0) { if (cur == null || s - cur.R > 8 * k) { cur = new Tok(); cur.L = s; res.Add(cur); } cur.G.Add(new int[] { s, x }); cur.R = x; s = -1; }
      }
      return res;
    }
    static string Str(byte[] g, int W, Tok t, int top, Set set, bool bold) {
      string best = null; double be = 1e9;
      for (int d = 0; d < 3; d++) { // แถวอาจคลาดขึ้นลง 1 พิกเซล
        int y = top + (d == 2 ? -1 : d); StringBuilder b = new StringBuilder(); double e = 0; bool ok = true;
        foreach (int[] q in t.G) { Hit h = Match(g, W, q[0], q[1], y, set, bold); if (!h.Ok) { ok = false; break; } b.Append(h.S); e += h.E; }
        if (ok && e < be) { be = e; best = b.ToString(); } if (best != null && be < 0.15 * t.G.Count) break;
      }
      if (best == null) throw new StopException("อ่านตัวเลขบางตัวในรายงานไม่ชัด"); return best;
    }
    static readonly double[] Right = new double[] { 200, 314, 451, 565, 680, 794, 908, 1046, 1159 }; // ขอบขวาของแต่ละช่อง (จากกว้างตาราง 1166)
    static decimal?[] Row(byte[] g, int W, List<Tok> toks, int skip, int left, double k, int top, Set set, bool bold) {
      decimal?[] v = new decimal?[9];
      for (int i = skip; i < toks.Count; i++) {
        double r = (toks[i].R - left) / k; int c = -1; for (int j = 0; j < 9; j++) if (Math.Abs(r - Right[j]) < 14) c = j;
        if (c < 0) { if (bold && r < 110) continue; throw new StopException("ตำแหน่งช่องในรายงานไม่ตรงกับที่รู้จัก"); }
        string s = Str(g, W, toks[i], top, set, bold); decimal d;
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
      string ds = Str(g, W, t1[0], tops[0], set, false); DateTime dt; if (!Dates.TryParse(ds, out dt)) throw new StopException("อ่านวันที่ในรายงานไม่ได้: " + ds);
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
    Ui u; Action<string> log; Point put; bool watch; public int LoadMs = 90000; public Bitmap LastShot;
    public Bot(Ui ui, Action<string> logger) { u = ui; log = logger; }
    void Check() { if (u.Esc()) throw new UserStop("กด Esc หยุดแล้ว"); if (watch) { Point p = u.Pos(); if (Math.Abs(p.X - put.X) > 12 || Math.Abs(p.Y - put.Y) > 12) throw new UserStop("มีคนขยับเมาส์ จึงหยุดให้ก่อน"); } }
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
    void Press(Point p, string name, string id, string say) { MoveTo(p); Wait(150); if (!u.Over(p, name, id)) throw new StopException("ตำแหน่ง" + say + "เปลี่ยนไป จึงไม่คลิก"); Check(); u.Click(); Wait(400); }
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
    public Sales Run(DateTime want) {
      try { return Go(want); } catch (Exception) { watch = false; if (dialog) try { u.CloseDialog("รายงานสรุปยอดขายสินค้า-สรุปตามวันที่"); } catch (Exception) { } throw; }
    }
    bool dialog;
    Sales Go(DateTime want) {
      log("เปิดหน้าต่าง Sea & Hill"); u.Open(); Rectangle w = u.Main(); put = u.Pos(); watch = true;
      Func<int, int, Point?> at = delegate(int x, int y) { return new Point(w.X + x, w.Y + y); };
      log("เปิดเมนู 4.ขาย"); Press(Locate("4.ขาย", null, null, at(187, 32), 5000, "เมนู 4.ขาย"), "4.ขาย", null, "เมนู 4.ขาย");
      Point s = Locate("4.14.รายงานสรุป", null, null, at(263, 363), 5000, "เมนู 4.14"); MoveTo(s); Wait(700); // ชี้ค้างให้เมนูย่อยเปิดเอง
      log("เลือกรายงาน 4.14.2"); Point r = Locate(Report, null, null, at(523, 387), 8000, "รายงาน 4.14.2"); Press(r, Report, null, "รายงาน 4.14.2");
      dialog = true; Locate(null, "_processButton", null, null, 20000, "หน้าต่างเลือกวันที่");
      log("ตั้งวันที่ " + Dates.Pos(want)); SetDate("จากวันที่:", want); SetDate("ถึงวันที่:", want);
      if (ReadDate("จากวันที่:") != want || ReadDate("ถึงวันที่:") != want) throw new StopException("วันที่ไม่ตรง จึงไม่ประมวลผล");
      log("กด Process"); Press(Locate(null, "_processButton", null, null, 5000, "ปุ่ม Process"), null, "_processButton", "ปุ่ม Process"); dialog = false;
      MoveTo(new Point(w.Right - 4, w.Bottom - 60)); log("รอรายงาน"); Sales last = null; string why = ""; bool none = false;
      for (int t = 0; t < LoadMs; t += 1500) { // ต้องอ่านได้เหมือนกัน 2 ครั้งติดกัน และวันที่ในรายงานต้องตรง
        Wait(1500); if (LastShot != null) LastShot.Dispose(); LastShot = u.Grab();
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
