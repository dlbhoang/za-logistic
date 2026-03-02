# Chamcong MySQL Backend - README

## 🎯 Mục đích

Chuyển toàn bộ hệ thống **Quản lý Chấm công & Lương** từ JSON files sang **MySQL database**.

## 📁 Cấu Trúc Thư Mục

```
/Users/dlb/Downloads/public 2/
├── server/
│   ├── package.json          (Dependencies)
│   ├── .env                  (Configuration)
│   ├── schema.sql            (Database schema)
│   ├── server.js             (Express server)
│   ├── db.js                 (MySQL connection)
│   ├── migrate.js            (Data migration script)
│   ├── routes/
│   │   └── data.js           (API endpoints)
│   └── quick-start.sh        (Setup script)
├── SETUP_MYSQL.md            (Full documentation)
└── (frontend files)
```

## 🚀 Quick Start (5 minutes)

### Linux/Mac
```bash
cd server
chmod +x quick-start.sh
./quick-start.sh
npm run dev
```

### Windows (Manual)
```powershell
cd server
npm install
# Edit .env with your MySQL credentials
npm run migrate
npm start
```

A helper PowerShell script is also provided at the repository root to automate these steps:

```powershell
# from repo root
.\deploy-windows.ps1
```
The script creates a `.env` template, installs dependencies, runs migrations, and launches the server.  For production you may run the server
under a process manager such as PM2 or NSSM.

## 📊 Database Schema

### Reference Tables (Master Data)
- **khachhang** - Customers
- **nhanvien** - Employees  
- **phuongtien** - Vehicles
- **mucluong** - Salary rates

### Transaction Tables (Monthly Data)
- **logchuyen** - Trip logs
- **chamcong** - Attendance
- **congno** - Debts
- **luong** - Salary (monthly)
- **chuyen** - Trips (monthly)

### System Tables
- **cell_formatting** - Cell styles/formats
- **data_version** - Version tracking
- **audit_log** - Change audit trail

## 🔌 API Endpoints

### Read Monthly Data
```
GET /api/filejson/Chamcong_01_2025.json
GET /api/filejson/Luong_01_2025.json
GET /api/filejson/final_data.json
```

### Update Data
```
PUT /api/filejson/Chamcong_01_2025.json
PUT /api/filejson/final_data.json
```

## 🔧 Configuration

Edit `server/.env`:
```
DB_HOST=localhost
DB_USER=root
DB_PASSWORD=your_password
DB_NAME=chamcong_db
API_PORT=3001
```

You can also control the URL exposed to the frontend by setting `FRONTEND_API_BASE_URL`:
```dotenv
# example for production
FRONTEND_API_BASE_URL=https://api.mycompany.com
```
The server will serve `/config.js` which assigns `window.API_BASE_URL` inside
static pages, allowing the UI to automatically pick up the correct API host
without manual client-side configuration.

## ⚙️ Commands

```bash
npm install       # Install dependencies
npm run migrate   # Migrate JSON → MySQL
npm start         # Run production server
npm run dev       # Run with auto-reload
```

## 🐛 Troubleshooting

1. **MySQL connection failed**
   - Check MySQL is running
   - Verify credentials in .env

2. **Migration failed**
   - Ensure database exists
   - Check filejson/ folder has data

3. **CORS error**
   - Update CORS_ORIGIN in .env
   - Or run on same domain

## 📖 Full Guide

See [SETUP_MYSQL.md](../SETUP_MYSQL.md) for:
- Detailed installation steps
- Database optimization
- Backup & restore
- Docker deployment
- Security best practices

## ✨ Features

- ✅ Full MySQL backend with API
- ✅ Data migration from JSON
- ✅ Cell formatting persistence
- ✅ Version tracking
- ✅ CORS support
- ✅ Production-ready

## 📞 Support

Check the frontend console & server logs for errors.

---

**Ready to migrate? Start with `npm install`** 🚀
