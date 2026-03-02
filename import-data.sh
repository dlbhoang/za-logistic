#!/bin/bash
# Import test data vào MySQL

DB_HOST="localhost"
DB_USER="root"
DB_PASSWORD=
DB_NAME="zalogistic"

echo "⏳ Importing test data vào $DB_NAME..."

mysql -h "$DB_HOST" -u "$DB_USER" -p"$DB_PASSWORD" "$DB_NAME" < insert-test-data.sql

if [ $? -eq 0 ]; then
  echo "✅ Test data imported successfully!"
else
  echo "❌ Error importing test data"
  exit 1
fi
