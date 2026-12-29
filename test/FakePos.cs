// โปรแกรมจำลองหน้าล็อกอิน Sea & Hill สำหรับทดสอบบน Windows จริง (ข้อมูลสมมติทั้งหมด)
using System; using System.Drawing; using System.Windows.Forms;
class Grid : Panel { public Grid() { SetStyle(ControlStyles.StandardClick | ControlStyles.StandardDoubleClick, true); } }
static class P {
  static Panel Field(Form f, string name, int y, string text, bool secret) { Panel p = new Panel(); p.AccessibleName = name; p.SetBounds(108, y, 501, 22); TextBox t = new TextBox(); t.Name = "textBox"; t.Dock = DockStyle.Fill; t.UseSystemPasswordChar = secret; t.Text = text; p.Controls.Add(t); f.Controls.Add(p); return p; }
  [STAThread] static void Main() {
    int row = 0; bool ok = false; Form f = new Form(); f.Text = "เลือกข้อมูล"; f.StartPosition = FormStartPosition.CenterScreen; f.ClientSize = new Size(620, 560); f.FormBorderStyle = FormBorderStyle.FixedDialog;
    Field(f, "รหัสผู้ใช้:", 300, "tester", false); Panel pass = Field(f, "รหัสผ่าน:", 325, "", true); string typed = ""; pass.Controls[0].TextChanged += delegate { typed = pass.Controls[0].Text; }; // จำแบบเดียวกับช่องที่ต้องรู้ว่ามีการพิมพ์
    Button b = new Button(); b.Name = "_buttonLogin"; b.Text = "เข้าสู่ระบบ"; b.SetBounds(520, 350, 87, 24); f.Controls.Add(b);
    Grid g = new Grid(); g.Name = "_gridDatabaseList"; g.BackColor = Color.White; g.SetBounds(11, 376, 598, 184); f.Controls.Add(g);
    b.Click += delegate { if (typed != "p@ss|ไทย") { MessageBox.Show(f, "รหัสผ่านไม่ถูกต้อง", "ผิดพลาด"); return; } ok = true; MessageBox.Show(f, "ยินดีต้อนรับ เข้าสู่ระบบ", "ยินดีต้อนรับ", MessageBoxButtons.OK, MessageBoxIcon.Information); };
    g.MouseDoubleClick += delegate(object s, MouseEventArgs e) { if (!ok) return; row = (int)Math.Floor((e.Y - 16.7) / 16.65) + 1; f.Close(); };
    Application.EnableVisualStyles(); Application.Run(f); if (row == 0) return;
    if (MessageBox.Show("กรุณาสำรองข้อมูลประจำวัน ต้องการดูคู่มือการสำรองข้อมูลหรือไม่", "เตือน", MessageBoxButtons.YesNo) != DialogResult.No) return;
    Form m = new Form(); m.Text = "DB_" + row + " : Sea And Hill POS Version : test"; m.WindowState = FormWindowState.Maximized; Application.Run(m);
  }
}
