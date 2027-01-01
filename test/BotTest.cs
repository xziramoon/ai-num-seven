// จำลอง POS เพื่อทดสอบขั้นตอนกด การพักเมื่อมีคนใช้เครื่อง และการทำต่อ (คอมไพล์ด้วย -define:TEST)
using System; using System.Collections.Generic; using System.Drawing; using PosSales;
class Fake : Ui {
  public string st = "home"; public DateTime from, to, shown; public Bitmap rep; public Point p; public string pane; public int clicks, n, opens, resets, fails; public Func<int, Point, Point> user; public Func<int, bool> keys, esc, cover;
  // หน้าต่างบันทึกจำลอง: mode 0 ปกติ 1 ไม่ขึ้นหน้าต่าง 2 หน้าต่างแปลก 3 ไฟล์แรกยังไม่ครบ 4 กดบันทึกแล้วไม่มีไฟล์ 5 มีข้อความขึ้นหลังเซฟ
  public int mode, saves, exports, dismissed; bool dlg, extra; public string body;
  public override void Watch() { dlg = extra = false; } public override bool SaveReady() { return dlg && mode != 2; } public override bool SaveOther() { return dlg || extra; } public override void Dismiss() { dismissed++; dlg = extra = false; }
  public override bool SaveAs(string f) { saves++; dlg = false; extra = mode == 5; if (mode != 4) System.IO.File.WriteAllText(f, ((mode == 3 && saves == 1 || mode == 6 && saves < 7 || noAll && inTake && vals[Cust] == "" || noOne && inTake && vals[Cust] != "" || failBase && from.Month == 9) ? body.Replace("Grand Total", "") : body).Replace("{d}", Dates.Pos(from) + "  : " + Dates.Pos(to))); return true; }
  public override Bitmap Screenshot() { return new Bitmap(1366, 768); }
  // หน้าล็อกอินจำลอง: logs = none/login/ok/list/warn/main
  public string at = "main", pass, title = "DB_2 : Sea And Hill POS Version", said; public bool wrong, noBackup; public int row, launches, logins, answers; int gridClicks;
  public override string Stage() { return at == "none" ? "none" : at == "upd" ? "busy" : at == "main" || at == "warn" ? "main" : "login"; } public override void Launch() { launches++; at = "upd"; vals["รหัสผ่าน:"] = ""; vals["รหัสผู้ให้บริการ:"] = vals["กลุ่มข้อมูล:"] = saved; if (single) said = "โปรแกรมเปิดอยู่แล้ว"; } public override string Title() { return title; } public override string User() { return "u"; }
  public int drop, updates; public bool stuck; public override bool BoxClear(string b) { edit = b; vals[b] = ""; return true; } public override void PassKey(char c) { if (drop-- != 1) vals[edit] += c; pass = vals["รหัสผ่าน:"]; } public override int PassLen() { return vals[edit].Length; }
  const string Cust = "รหัสลูกค้า/ลูกหนี้:"; public bool inTake, noAll, noOne, failBase, wrongRow; public int takes, realRow = 12; int loadClicks; public bool noSearch, hidden;
  public override Bitmap Shot(Rectangle r) { Bitmap b = new Bitmap(r.Width, r.Height); using (Graphics g = Graphics.FromImage(b)) g.Clear(Color.White); if (st != "load") return b; int line = vals["search"] == "4017" ? 1 : realRow; if (hidden && line != 1 || wrongRow && hidden) return b; int top = 24 + (int)Math.Round(16.45 * (line - 1)) - 6; for (int y = 0; y < Code4017.Shape.Length; y++) for (int x = 0; x < Code4017.Shape[0].Length; x++) if (Code4017.Shape[y][x] == '#') b.SetPixel(43 + x, top + y, Color.Black); return b; }
  public override bool Type(string s) { foreach (char c in s) if (c >= ' ') vals[edit] += c; return true; }
  string opened = ""; const string Takes = "รายงานสรุปมูลค่าการขาย 12 เดือน แยกตามลูกค้า";
  public override bool BoxAt(Point q) { if (noSearch || st != "load" || !new Rectangle(362, 156, 596, 20).Contains(q)) return false; edit = "search"; vals[edit] = ""; return true; } public override Rectangle FindIn(string w, string id) { return w == "Load Report" && id == "_gridData" && (st == "load" || opened != "") ? new Rectangle(276, 179, 842, 417) : w == Takes && opened == Takes && id == "_processButton" ? new Rectangle(983, 585, 86, 26) : Rectangle.Empty; } public override string ChildOf(string w) { return opened; }
  // รหัสร้านที่หน้าล็อกอินจำไว้ (saved) และโปรแกรมที่คนขายเปิดอยู่ (shop)
  string edit; public Dictionary<string, string> vals = new Dictionary<string, string> { { "รหัสผ่าน:", "" }, { "รหัสผู้ให้บริการ:", "HOME" }, { "กลุ่มข้อมูล:", "HOME" }, { Cust, "" } }; public string saved = "HOME", northPass = "p@ss|ไทย"; public int fresh, quits; public bool grid, single;
  public override string Value(string b) { return vals[b]; } public override void Fresh() { fresh++; at = "none"; st = "home"; } public bool work, refuse; public int left; public override bool Working() { return work; } public override bool Quit(bool ours) { if (!ours) { left++; if (refuse) return false; } else quits++; at = "none"; st = "home"; return true; }
  public override bool Updating() { return at == "upd"; } public override void CloseUpdate(bool force) { updates++; if (!stuck || force) at = "login"; } public override void FrontLogin() { } public override bool Enabled() { return at != "warn"; }
  public override Notice Said() { if (said != null) return new Notice { Title = "x", Text = said }; if (at == "ok") return new Notice { Title = "ยินดีต้อนรับ", Text = "a" }; if (at == "bad") return new Notice { Title = "ผิดพลาด", Text = "รหัสผิด" }; if (at == "warn") return new Notice { Title = "เตือน", Text = "กรุณาสำรองข้อมูลประจำวัน" }; return null; }
  public override void Answer(Notice m, bool no) { answers++; if (at == "ok" && !no) { if (saved == "NORTH" && !grid) { title = "NORTH : Sea And Hill POS Version"; at = "warn"; } else at = "list"; } else if (at == "warn" && no) at = "main"; else if (at == "bad") at = "login"; }
  Rectangle R(string name, string id, string under) {
    if (name == "4.17.รายงานอื่น ๆ") return st == "menu" ? new Rectangle(162, 418, 203, 22) : Rectangle.Empty; if (id == "_gridData") return st == "load" ? new Rectangle(276, 179, 842, 417) : Rectangle.Empty;
    if (id == "textBox" && under == Cust) return st == "dlg" ? new Rectangle(394, 205, 650, 21) : Rectangle.Empty;
    if (id == "textBox") return at == "login" ? new Rectangle(481, under == "รหัสผู้ให้บริการ:" ? 344 : under == "กลุ่มข้อมูล:" ? 366 : 413, 501, 22) : Rectangle.Empty;
    if (id == "_buttonLogin") return at == "login" ? new Rectangle(893, 438, 87, 24) : Rectangle.Empty; if (id == "_gridDatabaseList") return at == "list" ? new Rectangle(384, 467, 598, 184) : Rectangle.Empty;
    if (name == "CSV Export") return st == "report" ? new Rectangle(982, 91, 84, 22) : Rectangle.Empty;
    if (name == "4.ขาย") return new Rectangle(162, 23, 50, 18); if (name == "4.14.รายงานสรุป") return new Rectangle(162, 352, 203, 22); if (name != null && name.StartsWith("4.14.2")) return new Rectangle(365, 376, 316, 22);
    if (st == "dlg" || st == "cal") { if (id == "_processButton") return new Rectangle(983, 585, 86, 26); if (id == "_iconSearch") return new Rectangle(under[0] == 'จ' ? 583 : 963, 183, 18, 21); if (id == "monthCalendar1" && st == "cal") return new Rectangle(346, 232, 200, 162); } return Rectangle.Empty;
  }
  public override void Open() { opens++; } public override void Reset() { resets++; if (st != "report") st = "home"; } public override bool InFront() { return cover == null || !cover(n); } public override void CloseDialog(string x) { if (x == opened && opened != "") { opened = ""; return; } opened = ""; st = "home"; }
  public override Rectangle Main() { return new Rectangle(0, 0, 1366, 736); } public override Rectangle Find(string a, string b, string c) { return R(a, b, c); }
  public override bool Over(Point q, string name, string id) {
    if (name == "4.14.รายงานสรุป" && (st != "menu" && st != "sub" || fails-- > 0)) return false; if (name != null && name.StartsWith("4.14.2") && st != "sub") return false;
    foreach (string u in new[] { "จากวันที่:", "ถึงวันที่:", "รหัสผู้ให้บริการ:", "กลุ่มข้อมูล:", Cust }) if (R(name, id, u).Contains(q)) return !(st == "cal" && id != "monthCalendar1"); return false;
  }
  public override void Move(Point q) { p = q; if (st == "menu" && R("4.14.รายงานสรุป", null, null).Contains(q)) st = "sub"; } public override Point Pos() { return p; }
  public override void Sleep(int ms) { n++; if (user != null) p = user(n, p); } public override bool Esc() { return esc != null && esc(n); } public override bool Typed(bool m) { return keys != null && keys(n); }
  public override string Edit(string u) { return Dates.Pos(u[0] == 'จ' ? from : to); }
  public override void Click() {
    if (at == "login" && p.Y < 436) return; if (at == "login") { logins++; saved = vals["รหัสผู้ให้บริการ:"]; bool same = saved == vals["กลุ่มข้อมูล:"]; at = wrong || !same || pass != (saved == "NORTH" ? northPass : "p@ss|ไทย") ? "bad" : "ok"; return; } if (at == "list") { if (++gridClicks % 2 == 0) { row = (p.Y - 467 - 17) / 17 + 1; title = saved == "NORTH" ? "NORTH : Sea And Hill POS Version" : "DB_" + row + " : Sea And Hill POS Version"; at = noBackup ? "main" : "warn"; } return; }
    if (st == "report" && R("CSV Export", null, null).Contains(p)) { exports++; dlg = mode != 1; return; }
    if (st == "menu" && p.Y > 415 && p.Y < 442) { st = "load"; loadClicks = 0; vals["search"] = ""; return; } if (st == "load") { if (p.Y < 179) return; if (++loadClicks == 2) { int line = (int)((p.Y - 195) / 16.45) + 1; if (line == (vals["search"] == "4017" ? 1 : realRow) && !wrongRow) { opened = Takes; inTake = true; takes++; vals[Cust] = ""; st = "dlg"; } else { opened = "รายงานอื่น"; } } return; } if (st == "dlg" && p.Y >= 205 && p.Y < 227 && p.X < 1050) return;
    clicks++; if (st == "report" && p.Y < 45) st = "home"; if (st == "home") inTake = false; if (st == "home") st = "menu"; else if (st == "sub") st = "dlg";
    else if (st == "dlg") { if (p.Y < 210) { pane = p.X < 700 ? "จ" : "ถ"; DateTime d = pane == "จ" ? from : to; shown = new DateTime(d.Year, d.Month, 1); st = "cal"; } else { opened = ""; st = "report"; } }
    else if (st == "cal") { if (p.Y < 267) { shown = shown.AddMonths(p.X < 446 ? -1 : 1); return; } int lead = ((int)shown.DayOfWeek + 6) % 7, col = (int)Math.Round((p.X - 382) / 24.1), row = (int)Math.Round((p.Y - 289.7) / 15); DateTime d = shown.AddDays(row * 7 + col - lead); if (pane == "จ") from = d; else to = d; st = "dlg"; }
  }
  public override Bitmap Grab() { return st == "report" ? new Bitmap(rep) : new Bitmap(1366, 736); }
}
class T {
  static int bad;
  static void Go(string name, string rep, Action<Fake> set, Func<string, Fake, List<string>, bool> want) {
    DateTime d = new DateTime(2027, 1, 16); List<string> log = new List<string>(); Fake f = new Fake { from = d, to = d, rep = new Bitmap(rep) }; if (set != null) set(f); string r;
    Bot b = new Bot(f, log.Add); b.LoadMs = 6000; try { r = "OK " + b.Run(d.AddDays(-1)).Net; } catch (Exception e) { r = e.GetType().Name + " " + e.Message; }
    bool ok = want(r, f, log); if (!ok) bad++; Console.WriteLine((ok ? "ok  " : "FAIL ") + name + " | " + r + " | opens " + f.opens); if (!ok) Console.WriteLine(string.Join("\n     ", log.GetRange(Math.Max(0, log.Count - 10), Math.Min(10, log.Count)).ToArray()));
  }
  static int Main(string[] a) {
    Console.OutputEncoding = new System.Text.UTF8Encoding(false);
    string good = a[0] + "/report-fake.png", mis = a[0] + "/report-mismatch.png"; Func<string, Fake, List<string>, bool> done = delegate(string r, Fake f, List<string> l) { return r.StartsWith("OK 12345"); };
    Go("ปกติ", good, null, (r, f, l) => done(r, f, l) && f.opens == 1);
    Go("โดนเมาส์ครั้งเดียว แล้วทำต่อเอง", good, f => f.user = (n, p) => n == 12 ? new Point(p.X + 80, p.Y) : p, (r, f, l) => done(r, f, l) && f.opens == 2 && l.Contains("เครื่องว่างแล้ว ทำต่อ"));
    foreach (int at in new[] { 3, 20, 35, 50, 70, 90, 110, 130 }) { int k = at; Go("โดนเมาส์จังหวะ " + k, good, f => f.user = (n, p) => n >= k && n < k + 15 ? new Point(p.X + 30, p.Y + 9) : p, done); }
    Go("ขยับเมาส์ระหว่างรอรายงาน ไม่ต้องพัก", good, f => f.user = (n, p) => f.st == "report" ? new Point(n % 900, 300) : p, (r, f, l) => done(r, f, l) && f.opens == 1);
    Go("ยิงบาร์โค้ดอยู่ รอจนเลิก", good, f => f.keys = n => n > 10 && n < 400, (r, f, l) => done(r, f, l) && f.n > 580);
    Go("หน้าต่างอื่นบังรายงาน", good, f => f.cover = n => f.st == "report" && f.resets == 0, done);
    Go("Esc หยุดจริง", good, f => f.esc = n => n > 15, (r, f, l) => r.StartsWith("UserStop") && f.st != "report");
    Go("ใช้เครื่องไม่เลิก", good, f => f.keys = n => n > 10, (r, f, l) => r.StartsWith("UserStop"));
    Go("เมนูสะดุดครั้งแรก", good, f => f.fails = 30, (r, f, l) => done(r, f, l) && f.opens == 2);
    { DateTime a1 = new DateTime(2026, 12, 9), a2 = new DateTime(2026, 12, 16); string f0 = System.IO.Directory.GetFiles(a[0] + "/months", "closed*")[0], f1 = System.IO.Directory.GetFiles(a[0] + "/months", "bad*")[0];
      Fake f = new Fake { from = new DateTime(2027, 1, 2), to = new DateTime(2027, 1, 2), rep = new Bitmap(f0) }; Bot b = new Bot(f, delegate(string s) { }); b.LoadMs = 6000; Sales r = b.Run(a1, a2); bool ok = r.Rows.Count == 6 && f.from == a1 && f.to == a2; if (!ok) bad++; Console.WriteLine((ok ? "ok  " : "FAIL ") + "รายงานหลายวัน มีวันปิด");
      f = new Fake { from = a1, to = a1, rep = new Bitmap(f1) }; b = new Bot(f, delegate(string s) { }); b.LoadMs = 6000; ok = false; try { b.Run(new DateTime(2026, 12, 1), new DateTime(2026, 12, 8)); } catch (StopException) { ok = true; } if (!ok) bad++; Console.WriteLine((ok ? "ok  " : "FAIL ") + "รายงานหลายวันรวมไม่ตรง ไม่ใช้"); }
    string dir = System.IO.Path.Combine(System.IO.Path.GetTempPath(), "seven-csv"); if (System.IO.Directory.Exists(dir)) System.IO.Directory.Delete(dir, true);
    Action<string, Action<Fake>, Func<string, Fake, bool>> csv = delegate(string name, Action<Fake> set, Func<string, Fake, bool> want) {
      DateTime c1 = new DateTime(2026, 12, 1), c2 = new DateTime(2026, 12, 27); Fake f = new Fake { from = c2.AddDays(1), to = c2.AddDays(1), rep = new Bitmap(good), body = "x\r\n : 1/12/2569  : 27/12/2569 \r\nGrand Total : ,1" }; set(f); List<string> log = new List<string>(); string r;
      Bot b = new Bot(f, log.Add); b.LoadMs = 9000; b.Csv = System.IO.Path.Combine(dir, name); try { b.Run(c1, c2); r = "OK"; } catch (Exception e) { r = e.GetType().Name + " " + e.Message; if (b.LastShot != null) r += " +ภาพ"; }
      bool ok = want(r, f) && (r != "OK" || System.IO.File.Exists(b.CsvFile)); if (!ok) bad++; Console.WriteLine((ok ? "ok  " : "FAIL ") + "CSV " + name + " | " + r + " | exports " + f.exports + " saves " + f.saves); if (!ok) Console.WriteLine(string.Join("\n     ", log.ToArray()));
    };
    { Fake f = new Fake { from = new DateTime(2026, 12, 29), to = new DateTime(2026, 12, 29), rep = new Bitmap(good), body = "x\r\n : 1/9/2569  : 30/9/2569 \r\nGrand Total : ,1" }; Bot b = new Bot(f, s => { }); b.LoadMs = 9000; b.Csv = System.IO.Path.Combine(dir, "base"); string r = "OK"; try { b.Run(new DateTime(2026, 9, 1), new DateTime(2026, 9, 30)); } catch (Exception e) { r = e.Message; }
      bool ok = r == "OK" && f.from == new DateTime(2026, 9, 1) && f.to == new DateTime(2026, 9, 30); if (!ok) bad++; Console.WriteLine((ok ? "ok  " : "FAIL ") + "CSV ย้อนไปกันยา | " + r); }
    { Fake f = new Fake { from = new DateTime(2026, 12, 30), to = new DateTime(2026, 12, 30), rep = new Bitmap(good), mode = 6, body = "x\r\n : 1/1/2569  : 30/11/2569 \r\nGrand Total : ,1" }; Bot b = new Bot(f, s => { }); b.LoadMs = 90000; b.Csv = System.IO.Path.Combine(dir, "year"); string r = "OK"; try { b.Run(new DateTime(2026, 1, 1), new DateTime(2026, 11, 30)); } catch (Exception e) { r = e.Message; }
      bool ok = r == "OK" && f.saves == 7; if (!ok) bad++; Console.WriteLine((ok ? "ok  " : "FAIL ") + "CSV ทั้งปี โหลดช้า | " + r + " saves " + f.saves); }
    { DateTime ny = new DateTime(2027, 1, 1), eve = new DateTime(2026, 12, 31); Fake f = new Fake { from = ny, to = ny, rep = new Bitmap(good), body = "x\r\n : 31/12/2569  : 31/12/2569 \r\nGrand Total : ,1" }; Bot b = new Bot(f, x => { }); b.LoadMs = 9000; b.Csv = System.IO.Path.Combine(dir, "day"); string r = "OK"; try { b.Run(eve, eve); } catch (Exception e) { r = e.Message; }
      bool ok = r == "OK" && f.from == eve && f.to == eve; if (!ok) bad++; Console.WriteLine((ok ? "ok  " : "FAIL ") + "CSV วันเดียวข้ามปี | " + r); }
    csv("ปกติ", f => { }, (r, f) => r == "OK" && f.exports == 1 && f.opens == 1);
    csv("ไม่ขึ้นหน้าต่าง", f => f.mode = 1, (r, f) => r.StartsWith("StopException") && r.EndsWith("+ภาพ") && f.exports == 1 && f.opens == 1);
    csv("หน้าต่างแปลก", f => f.mode = 2, (r, f) => r.Contains("ไม่รู้จัก") && f.saves == 0 && f.dismissed > 0);
    csv("ไฟล์แรกไม่ครบ", f => f.mode = 3, (r, f) => r == "OK" && f.exports == 2);
    csv("ไม่มีไฟล์", f => f.mode = 4, (r, f) => r.Contains("ไม่เจอไฟล์"));
    csv("ข้อความหลังเซฟ", f => f.mode = 5, (r, f) => r == "OK" && f.dismissed > 0);
    csv("วันที่ไม่ตรง", f => f.body = f.body.Replace("27/12", "26/12"), (r, f) => r.Contains("ไม่ตรง") && f.exports == 3);
    csv("โดนเมาส์ตอนจะกด", f => f.user = (n, p) => f.st == "report" && f.exports == 0 && n % 97 == 0 ? new Point(p.X + 60, p.Y + 40) : p, (r, f) => r == "OK");
    csv("รายงานไม่ขึ้น", f => f.rep = new Bitmap(1366, 736), (r, f) => r.Contains("รายงานไม่ขึ้น") && f.exports == 0);
    Action<string, int, Action<Fake>, Func<string, Fake, bool>> log1 = delegate(string name, int line, Action<Fake> set, Func<string, Fake, bool> want) {
      DateTime d = new DateTime(2027, 1, 16); Fake f = new Fake { from = d, to = d, rep = new Bitmap(good), at = "none" }; set(f); List<string> log = new List<string>(); string r;
      Bot b = new Bot(f, log.Add); b.LoadMs = 6000; b.Pass = "p@ss|ไทย"; b.Db = "DB_" + 2; b.Line = line; try { r = "OK " + b.Run(d.AddDays(-1)).Net; } catch (Exception e) { r = e.GetType().Name + " " + e.Message; }
      bool ok = want(r, f) && !string.Join(" ", log.ToArray()).Contains("p@ss"); if (!ok) bad++; Console.WriteLine((ok ? "ok  " : "FAIL ") + "ล็อกอิน " + name + " | " + r + " | logins " + f.logins + " row " + f.row); if (!ok) Console.WriteLine(string.Join("\n     ", log.ToArray()));
    };
    bool withBase = false; Bot seen = null;
    Action<string, Action<Fake>, Func<string, Fake, string, bool>> shop = delegate(string name, Action<Fake> set, Func<string, Fake, string, bool> want) {
      DateTime c1 = new DateTime(2026, 12, 1), c2 = new DateTime(2026, 12, 27); Fake f = new Fake { from = c2.AddDays(1), to = c2.AddDays(1), rep = new Bitmap(good), body = "x\r\n : {d} \r\nGrand Total : ,1" }; set(f); List<string> log = new List<string>(); string r, home = "";
      Bot b = new Bot(f, log.Add); b.LoadMs = 9000; b.Pass = "p@ss|ไทย"; b.Db = "DB_2"; b.Line = 2; b.Code = "HOME"; b.Csv = System.IO.Path.Combine(dir, "north-" + f.GetHashCode()); seen = b; if (withBase) { b.Cut = new DateTime(2026, 9, 27); b.NeedSales = b.NeedTake = true; } try { b.Other(c1, c2, f.northPass, "NORTH", "C-1", ok1 => home += ok1 ? "+" : "-"); r = "OK"; } catch (Exception e) { r = e.GetType().Name + " " + e.Message; }
      bool ok = want(r, f, home) && (r != "OK" || System.IO.File.Exists(b.CsvFile) && System.IO.File.Exists(b.TakeDay) && System.IO.File.Exists(b.TakeMonth) && !b.CsvFile.Contains("take") && b.TakeDay.Contains("take-day") && b.TakeMonth.Contains("take-month") && f.takes >= 2) && !string.Join(" ", log.ToArray()).Contains("p@ss") && f.quits <= f.fresh && !(f.at == "main" && f.title.StartsWith("NORTH")); if (!ok) bad++; Console.WriteLine((ok ? "ok  " : "FAIL ") + "ร้านเหนือ " + name + " | " + r + " | home " + home + " saved " + f.saved + " fresh " + f.fresh); if (!ok) Console.WriteLine(string.Join("\n     ", log.ToArray()));
    };
    shop("ปกติ คืนหน้าล็อกอินเป็นร้านนี้", f => { }, (r, f, h) => r == "OK" && h == "-+" && f.saved == "HOME" && f.row == 2 && f.fresh == 2 && f.left == 1 && f.quits == 1 && f.at == "main" && f.title.StartsWith("DB_2"));
    shop("วงเวียนมีงานค้าง ไม่ปิด", f => f.work = true, (r, f, h) => r == "OK" && h == "-+" && f.left == 0 && f.quits == 2);
    shop("วงเวียนถามเรื่องงานค้าง ไม่ปิด", f => f.refuse = true, (r, f, h) => r == "OK" && h == "-+" && f.left == 1 && f.quits == 2);
    shop("เปิดฐานอื่นอยู่ ไม่แตะ", f => f.title = "DB_9 : Sea And Hill POS", (r, f, h) => r.StartsWith("NotReady") && f.left == 0 && f.fresh == 0);
    shop("กรองเฉพาะวงเวียน", f => f.noAll = true, (r, f, h) => r == "OK" && f.takes == 2 && f.vals["รหัสลูกค้า/ลูกหนี้:"] == "C-1:C-1" && f.saved == "HOME");
    shop("ไม่ได้เบิก ยืนยันด้วยทุกลูกค้า", f => f.noOne = true, (r, f, h) => r == "OK" && f.takes == 4 && f.vals["รหัสลูกค้า/ลูกหนี้:"] == "" && f.saved == "HOME");
    shop("กรองก็ไม่ได้ ทุกลูกค้าก็ไม่ได้", f => f.noOne = f.noAll = true, (r, f, h) => r.StartsWith("StopException") && f.takes == 2 && h == "-+" && f.saved == "HOME");
    shop("4017 ไม่อยู่ในจอ ต้องค้นหา", f => f.hidden = true, (r, f, h) => r == "OK" && f.takes == 2);
    shop("ไม่เห็น 4017 เลย ไม่คลิก", f => f.hidden = f.noSearch = true, (r, f, h) => r.Contains("ไม่เห็นรายงาน 4017") && f.takes == 0 && h == "-+" && f.saved == "HOME");
    shop("ลำดับรายงาน 4.17 เปลี่ยน ไม่ใช้", f => f.wrongRow = true, (r, f, h) => r.Contains("เปิดได้รายงานอื่น") && f.takes == 0 && h == "-+" && f.saved == "HOME");
    withBase = true; shop("ดึงเดือนฐานด้วย", f => { }, (r, f, h) => r == "OK" && f.takes == 3 && seen.BaseSales != null && seen.BaseTake != null && System.IO.File.ReadAllText(seen.BaseSales).Contains("30/09/2569") && System.IO.File.ReadAllText(seen.BaseTake).Contains("27/09/2569") && f.saved == "HOME");
    shop("เดือนฐานไม่ได้ ยอดหลักยังใช้ได้", f => f.failBase = true, (r, f, h) => r == "OK" && seen.BaseSales == null && h == "-+" && f.saved == "HOME"); withBase = false;
    shop("รหัสผ่านคนละตัว", f => f.northPass = "other", (r, f, h) => r == "OK" && f.saved == "HOME");
    shop("ต้องเลือกฐานข้อมูลเอง", f => f.grid = true, (r, f, h) => r == "OK" && f.saved == "HOME");
    shop("เปิดร้านเหนือไม่ได้", f => f.single = true, (r, f, h) => r.StartsWith("NotReady") && h == "" && f.logins == 0 && f.fresh == 3);
    shop("เซฟ CSV ไม่ได้ ก็ยังคืนหน้าล็อกอิน", f => f.mode = 1, (r, f, h) => r.StartsWith("StopException") && h == "-+" && f.saved == "HOME");
    shop("กด Esc เตือนไว้", f => f.esc = n => f.saved == "NORTH", (r, f, h) => r.StartsWith("UserStop") && h == "-" && f.fresh == 1);
    foreach (int k0 in new[] { 10, 20, 30, 45, 60, 90, 120, 160, 200, 260, 320 }) { int k = k0; shop("โดนเมาส์จังหวะ " + k, f => f.user = (n, p) => n >= k && n < k + 8 ? new Point(p.X + 30, p.Y + 9) : p, (r, f, h) => r == "OK" && h == "-+" && f.saved == "HOME"); }
    log1("เปิดโปรแกรมเองจนได้ยอด", 2, f => { }, (r, f) => r == "OK 12345.00" && f.launches == 1 && f.logins == 1 && f.row == 2 && f.answers == 2);
    log1("หน้าอัปเดตกด Close ไม่ไป", 2, f => f.stuck = true, (r, f) => r == "OK 12345.00" && f.updates == 2);
    log1("พิมพ์ตกหนึ่งตัว พิมพ์ใหม่", 2, f => f.drop = 3, (r, f) => r == "OK 12345.00" && f.logins == 1);
    log1("ค้างหน้าล็อกอินอยู่ ไม่มีเตือนสำรอง", 2, f => { f.at = "login"; f.noBackup = true; }, (r, f) => r == "OK 12345.00" && f.launches == 0);
    log1("เปิดไว้แล้ว ไม่ต้องทำอะไร", 2, f => f.at = "main", (r, f) => r == "OK 12345.00" && f.logins == 0);
    log1("รหัสผิด ลองครั้งเดียว", 2, f => f.wrong = true, (r, f) => r.StartsWith("BadLogin") && r.Contains("รหัสผิด") && f.logins == 1);
    log1("เลือกผิดบรรทัด", 3, f => { }, (r, f) => r.StartsWith("BadLogin") && f.row == 3 && f.st == "home");
    log1("คนเปิดฐานอื่นไว้", 2, f => { f.at = "main"; f.title = "DB_9 : Sea And Hill POS"; }, (r, f) => r.StartsWith("NotReady") && f.clicks == 0);
    log1("ข้อความไม่รู้จัก", 2, f => { f.at = "login"; f.said = "แปลก"; }, (r, f) => r.StartsWith("NotReady") && r.Contains("แปลก") && f.answers == 0);
    foreach (int k0 in new[] { 4, 8, 16, 24, 36, 50, 65, 80, 100, 115 }) { int k = k0; log1("โดนเมาส์จังหวะ " + k, 2, f => f.user = (n, p) => n >= k && n < k + 8 ? new Point(p.X + 30, p.Y + 9) : p, (r, f) => r == "OK 12345.00" && f.logins == 1); }
    Go("ตัวเลขไม่ลงตัว ไม่ใช้", mis, null, (r, f, l) => r.StartsWith("StopException"));
    Console.WriteLine(bad == 0 ? "bot ผ่านทั้งหมด" : "bot พลาด " + bad); return bad;
  }
}
