#!/bin/bash
# server/quick-start.sh - Script nhanh để setup MySQL + API

set -e

echo "🚀 Starting Quick Setup for Chamcong MySQL Backend"
echo ""

# 1. Kiểm tra Node.js
if ! command -v node &> /dev/null; then
    echo "❌ Node.js không tìm thấy. Vui lòng cài Node.js trước."
    exit 1
fi
echo "✓ Node.js: $(node --version)"

# 2. Kiểm tra MySQL
if ! command -v mysql &> /dev/null; then
    echo "❌ MySQL không tìm thấy. Vui lòng cài MySQL trước."
    exit 1
fi
echo "✓ MySQL: $(mysql --version)"

# 3. Cài dependencies
echo ""
echo "📦 Installing dependencies..."
npm install

# 4. Tạo .env từ template
if [ ! -f ".env" ]; then
    echo ""
    echo "📝 Creating .env file..."
    cat > .env << EOF
DB_HOST=localhost
DB_USER=root
DB_PASSWORD=
DB_NAME=chamcong_db
DB_PORT=3306

API_PORT=3001
API_HOST=0.0.0.0

NODE_ENV=development

CORS_ORIGIN=http://localhost:5173,http://localhost:3000,*
EOF
    echo "⚠️  .env created. Please edit it with your database credentials."
    echo "   Editor: nano .env"
fi

# 5. Tạo database
echo ""
echo "🗄️  Creating MySQL database..."
read -p "MySQL root password: " -s MYSQL_PASS
echo ""

if [ -z "$MYSQL_PASS" ]; then
    mysql -u root -e "CREATE DATABASE IF NOT EXISTS chamcong_db;"
    mysql -u root chamcong_db < schema.sql
else
    mysql -u root -p"$MYSQL_PASS" -e "CREATE DATABASE IF NOT EXISTS chamcong_db;"
    mysql -u root -p"$MYSQL_PASS" chamcong_db < schema.sql
fi

echo "✓ Database created"

# 6. Migration
echo ""
echo "📥 Migrating data from JSON files..."
npm run migrate

echo ""
echo "✓ Quick setup completed!"
echo ""
echo "🚀 To start the API server, run:"
echo "   npm run dev"
echo ""
echo "📚 Full documentation: ../SETUP_MYSQL.md"
