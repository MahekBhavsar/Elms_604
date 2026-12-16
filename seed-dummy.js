const mongoose = require('mongoose');
const URI = 'mongodb+srv://snehaljoshihappysoul_db_user:jmJk0zbC9dqTt5U8@cluster0.bnen0s3.mongodb.net/elmsDemo?appName=Cluster0&retryWrites=true&w=majority';

const User    = mongoose.model('User',    new mongoose.Schema({}, { strict: false, collection: 'users' }));
const Session = mongoose.model('Session', new mongoose.Schema({}, { strict: false, collection: 'active_sessions' }));
const LType   = mongoose.model('LType',   new mongoose.Schema({}, { strict: false, collection: 'leave_types' }));
const Leave   = mongoose.model('Leave',   new mongoose.Schema({}, { strict: false, collection: 'leave_applications' }));

async function run() {
  await mongoose.connect(URI);
  console.log('Connected to Atlas');

  // ── 1. Dummy Users ────────────────────────────────────────────────
  const users = [
    { sr_no: 901, 'Employee Code': 901, Name: 'Dr. Arjun Mehta',  Email: 'admin@elms.demo', Password: 1001, role: 'Admin, HOD', department: 'Computer', dept_code: 1, managed_depts: '1', staffType: 'Teaching', atlasSynced: true },
    { sr_no: 902, 'Employee Code': 902, Name: 'Dr. Priya Sharma', Email: 'hod@elms.demo',   Password: 1002, role: 'HOD',        department: 'Science',  dept_code: 2, managed_depts: '2', staffType: 'Teaching', atlasSynced: true },
    { sr_no: 903, 'Employee Code': 903, Name: 'Mr. Rahul Desai',  Email: 'staff@elms.demo', Password: 1003, role: 'Staff',      department: 'Science',  dept_code: 2, staffType: 'Teaching', atlasSynced: true },
  ];
  for (const u of users) {
    await User.findOneAndUpdate({ Email: u.Email }, u, { upsert: true, new: true });
    console.log(`✅ User: ${u.Email}`);
  }

  // ── 2. Active Session ─────────────────────────────────────────────
  await Session.findOneAndUpdate(
    {},
    { sessionName: '2025-2026', startDate: '2025-06-01', endDate: '2026-05-31', atlasSynced: true },
    { upsert: true, new: true }
  );
  console.log('✅ Session: 2025-2026');

  // ── 3. Leave Types ────────────────────────────────────────────────
  const leaveTypes = [
    { leave_name: 'CL',  total_yearly_limit: 12, dept_code: 0, staffType: 'All', can_carry_forward: false, sessionName: '2025-2026', atlasSynced: true },
    { leave_name: 'SL',  total_yearly_limit: 12, dept_code: 0, staffType: 'All', can_carry_forward: true,  sessionName: '2025-2026', atlasSynced: true },
    { leave_name: 'AL',  total_yearly_limit: 0,  dept_code: 0, staffType: 'All', can_carry_forward: false, sessionName: '2025-2026', atlasSynced: true },
    { leave_name: 'VAL', total_yearly_limit: 0,  dept_code: 0, staffType: 'All', can_carry_forward: false, sessionName: '2025-2026', atlasSynced: true },
    { leave_name: 'EL',  total_yearly_limit: 12, dept_code: 0, staffType: 'All', can_carry_forward: true,  sessionName: '2025-2026', atlasSynced: true },
    { leave_name: 'SAT', total_yearly_limit: 12, dept_code: 0, staffType: 'All', can_carry_forward: false, sessionName: '2025-2026', atlasSynced: true },
    { leave_name: 'DL',  total_yearly_limit: 0,  dept_code: 0, staffType: 'All', can_carry_forward: false, sessionName: '2025-2026', atlasSynced: true },
  ];
  for (const lt of leaveTypes) {
    await LType.findOneAndUpdate(
      { leave_name: lt.leave_name, dept_code: lt.dept_code, staffType: lt.staffType, sessionName: lt.sessionName },
      lt, { upsert: true, new: true }
    );
  }
  console.log('✅ Leave types seeded');

  // ── 4. Five Dummy Leave Applications ──────────────────────────────
  await Leave.deleteMany({ sr_no: { $gte: 1001, $lte: 1005 } });
  const leaves = [
    { sr_no: 1001, Emp_CODE: 903, Name: 'Mr. Rahul Desai',  Dept_Code: 2, 'Type of Leave': 'CL',  From: '2025-07-10', To: '2025-07-11', 'Total Days': 2, sessionName: '2025-2026', Status: 'Approved',      Reason: 'Personal work',           atlasSynced: true },
    { sr_no: 1002, Emp_CODE: 903, Name: 'Mr. Rahul Desai',  Dept_Code: 2, 'Type of Leave': 'SL',  From: '2025-08-05', To: '2025-08-07', 'Total Days': 3, sessionName: '2025-2026', Status: 'HOD Approved',  Reason: 'Medical – fever',         atlasSynced: true },
    { sr_no: 1003, Emp_CODE: 902, Name: 'Dr. Priya Sharma', Dept_Code: 2, 'Type of Leave': 'CL',  From: '2025-09-01', To: '2025-09-01', 'Total Days': 1, sessionName: '2025-2026', Status: 'Final Approved', Reason: 'Family function',          atlasSynced: true },
    { sr_no: 1004, Emp_CODE: 903, Name: 'Mr. Rahul Desai',  Dept_Code: 2, 'Type of Leave': 'EL',  From: '2025-10-20', To: '2025-10-22', 'Total Days': 3, sessionName: '2025-2026', Status: 'Pending',       Reason: 'Earned leave utilization', atlasSynced: true },
    { sr_no: 1005, Emp_CODE: 902, Name: 'Dr. Priya Sharma', Dept_Code: 2, 'Type of Leave': 'SL',  From: '2025-11-03', To: '2025-11-04', 'Total Days': 2, sessionName: '2025-2026', Status: 'Rejected',      Reason: 'Not feeling well', Reject_Reason: 'Insufficient documents', atlasSynced: true },
  ];
  for (const l of leaves) {
    await new Leave(l).save();
    console.log(`✅ Leave #${l.sr_no}: ${l.Name} – ${l['Type of Leave']} (${l.Status})`);
  }

  console.log('\n🎉 All dummy data seeded successfully!');
  await mongoose.disconnect();
}

run().catch(e => { console.error(e.message); process.exit(1); });
