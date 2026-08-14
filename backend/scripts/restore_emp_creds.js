const sqlite3 = require('sqlite3');
const bcrypt = require('bcryptjs');
const db = new sqlite3.Database('./data/database.db');
const empPass = 'abc@123';
const hashedEmpPass = bcrypt.hashSync(empPass, 10);

db.all("SELECT * FROM users WHERE role = 'team_head'", (err, rows) => {
  if (err) return console.error(err);
  rows.forEach(u => {
    if (u.empid) {
      const origUserid = `emp_${String(u.empid).padStart(3, '0')}`;
      db.run(
        "UPDATE users SET userid = ?, password = ?, temp_password = ? WHERE empid = ?",
        [origUserid, hashedEmpPass, empPass, u.empid],
        (e) => console.log(`Restored ${u.fullname} (${origUserid}) credentials:`, e || 'OK')
      );
    }
  });
});
