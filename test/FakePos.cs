// โปรแกรมจำลองหน้าล็อกอิน Sea & Hill สำหรับทดสอบบน Windows จริง (ข้อมูลสมมติทั้งหมด)
using System; using System.Drawing; using System.Windows.Forms;
class Grid : Panel { public Grid() { SetStyle(ControlStyles.StandardClick | ControlStyles.StandardDoubleClick, true); } }
static class P {
  static Panel Field(Form f, string name, int y, string text, bool secret) { Panel p = new Panel(); p.AccessibleName = name; p.SetBounds(108, y, 501, 22); TextBox t = new TextBox(); t.Name = "textBox"; t.Dock = DockStyle.Fill; t.UseSystemPasswordChar = secret; t.Text = text; p.Controls.Add(t); f.Controls.Add(p); return p; }
  [STAThread] static void Main() {
    Application.EnableVisualStyles(); Form up = new Form(); up.Text = "Check for Update"; up.StartPosition = FormStartPosition.CenterScreen; up.ClientSize = new Size(420, 140); Button cl = new Button(); cl.Text = "Close"; cl.SetBounds(340, 110, 72, 22); cl.Click += delegate { up.Close(); }; up.Controls.Add(cl); Application.Run(up); // ค้างจนกว่าจะกด Close
    string memo = System.IO.Path.Combine(System.IO.Path.GetTempPath(), "fakepos-code.txt"), code = System.IO.File.Exists(memo) ? System.IO.File.ReadAllText(memo) : "HOME"; // จำรหัสร้านล่าสุดแบบโปรแกรมจริง
    int row = 0; bool ok = false; Form f = new Form(); f.Text = "เลือกข้อมูล"; f.StartPosition = FormStartPosition.CenterScreen; f.ClientSize = new Size(620, 560); f.FormBorderStyle = FormBorderStyle.FixedDialog;
    Panel who = Field(f, "รหัสผู้ให้บริการ:", 250, code, false), grp = Field(f, "กลุ่มข้อมูล:", 275, code, false);
    Field(f, "รหัสผู้ใช้:", 300, "tester", false); Panel pass = Field(f, "รหัสผ่าน:", 325, "", true); string typed = ""; pass.Controls[0].KeyPress += delegate(object s, KeyPressEventArgs e) { typed += e.KeyChar; }; // นับเฉพาะตัวที่พิมพ์เข้ามาทีละตัว
    Button b = new Button(); b.Name = "_buttonLogin"; b.Text = "เข้าสู่ระบบ"; b.SetBounds(520, 350, 87, 24); f.Controls.Add(b);
    Grid g = new Grid(); g.Name = "_gridDatabaseList"; g.BackColor = Color.White; g.SetBounds(11, 376, 598, 184); f.Controls.Add(g);
    b.Click += delegate { code = who.Controls[0].Text; System.IO.File.WriteAllText(memo, code); if (typed != "p@ss|ไทย" || code != grp.Controls[0].Text) { MessageBox.Show(f, "รหัสผ่านไม่ถูกต้อง", "ผิดพลาด"); return; } ok = true; MessageBox.Show(f, "ยินดีต้อนรับ เข้าสู่ระบบ", "ยินดีต้อนรับ", MessageBoxButtons.OK, MessageBoxIcon.Information); if (code == "NORTH") { row = 1; f.Close(); } };
    g.MouseDoubleClick += delegate(object s, MouseEventArgs e) { if (!ok) return; row = (int)Math.Floor((e.Y - 16.7) / 16.65) + 1; f.Close(); };
    Application.Run(f); if (row == 0) return;
    if (MessageBox.Show("กรุณาสำรองข้อมูลประจำวัน ต้องการดูคู่มือการสำรองข้อมูลหรือไม่", "เตือน", MessageBoxButtons.YesNo) != DialogResult.No) return;
    Form m = new Form(); m.Text = (code == "NORTH" ? code : "DB_" + row) + " : Sea And Hill POS Version : test"; m.WindowState = FormWindowState.Maximized; m.FormClosing += delegate(object s, FormClosingEventArgs e) { if (e.CloseReason == CloseReason.UserClosing) e.Cancel = MessageBox.Show(m, "ต้องการออกจากโปรแกรมหรือไม่", "ยืนยัน", MessageBoxButtons.YesNo) != DialogResult.Yes; }; Application.Run(m);
  }
}
