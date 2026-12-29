#!/bin/sh
# เพิ่มเลขเวอร์ชัน 1 ขั้น ใส่วันที่วันนี้ และเปลี่ยน ?v= ใน index.html ให้เครื่องของผู้ใช้โหลดไฟล์ใหม่
set -e
cd "$(dirname "$0")"
n=$(sed -n "s/.*v: '1\.\([0-9]*\)'.*/\1/p" assets/version.js)
n=$((n + 1))
d=$(TZ=Asia/Bangkok date +%F)
sed -i.bak "s/v: '1\.[0-9]*', date: '[0-9-]*'/v: '1.$n', date: '$d'/" assets/version.js
sed -i.bak "s/?v=[0-9]*\"/?v=$n\"/g" index.html
rm -f assets/version.js.bak index.html.bak
echo "เวอร์ชัน 1.$n ($d)"
