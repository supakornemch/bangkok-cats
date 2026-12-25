# แมวเยาวราช · Bangkok Cats 3D

[เล่นบน GitHub Pages](https://supakornemch.github.io/bangkok-cats/)

เกมเดินสำรวจตรอกเยาวราชจำลองในกรุงเทพฯ ยามค่ำคืน ใช้ Three.js และ WebGL มุมมองบุคคลที่สาม เล่นคนเดียว เก็บดาว 5 ดวงตามทางเพื่อจุดพลุฉลอง

## วิธีเล่น

- แตะที่พื้นหรือดาวเพื่อเดิน กด WASD / ลูกศร หรือใช้จอยซ้ายบนมือถือ
- ลากเพื่อหมุนกล้อง บีบนิ้วหรือเลื่อนล้อเมาส์เพื่อซูม กด R เพื่อคืนมุมกล้อง
- กระโดดด้วย Space หรือปุ่มอุ้งเท้าขวาบนมือถือ
- เปิดเมนูด้านขวาบนหรือกด M เพื่อเปลี่ยนสีแมวและสายรัด เปิดเสียง ถ่ายรูป จุดพลุ หรือฝากคำอธิษฐาน
- การปล่อยโคมเก็บ 30 ข้อความล่าสุดไว้ใน localStorage ของเบราว์เซอร์ ลิงก์ที่แชร์มีข้อความอยู่หลัง # ทุกคนที่มีลิงก์จะอ่านข้อความได้ หลีกเลี่ยงการใส่ข้อมูลส่วนตัว

## วิธีรัน

เปิดเว็บเซิร์ฟเวอร์จากโฟลเดอร์เกม โดยใช้คำสั่งด้านล่าง แล้วไปที่ http://localhost:8000/ ในเบราว์เซอร์ที่รองรับ WebGL

```sh
python3 -m http.server 8000
```

GitHub Pages ใช้รากของสาขา gh-pages เกมอ่านทรัพยากรจากรีโปโดยตรง ไม่ต้อง build หรือใช้ API key

## แหล่งที่มา

ฉาก สิ่งของ และโมเดลแมวสร้างด้วย JavaScript
- Three.js r128 (MIT) ดู vendor/LICENSE-three.txt
- Mitr Medium (SIL Open Font License 1.1) ดู vendor/OFL-Mitr.txt
- ภาพพื้นผิวจาก [Poly Haven](https://polyhaven.com/license) เผยแพร่เป็น CC0
  - [Pavement 04](https://polyhaven.com/a/pavement_04) สำหรับพื้นถนนและ normal map
  - [Asphalt 02](https://polyhaven.com/a/asphalt_02) สำหรับ roughness
  - [Dirty Tiles](https://polyhaven.com/a/dirty_tiles), [Plaster Brick 01](https://polyhaven.com/a/plaster_brick_01), [Peeling Painted Wall](https://polyhaven.com/a/peeling_painted_wall)
  - [Painted Metal Shutter](https://polyhaven.com/a/painted_metal_shutter), [Worn Shutter](https://polyhaven.com/a/worn_shutter), [Rusty Painted Metal](https://polyhaven.com/a/rusty_painted_metal)
