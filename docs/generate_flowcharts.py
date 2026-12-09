"""Regenerate README diagrams: python docs/generate_flowcharts.py (requires Pillow)."""
from pathlib import Path
import math
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent
FONT_DIR = Path('C:/Windows/Fonts')
NAVY, TEAL, RED = '#0b2d40', '#0b9188', '#d52c35'
BLUE, BORDER, GRAY = '#eef4fa', '#c9d7e3', '#526b82'

class Chart:
    def __init__(self, width, height, title, subtitle, planned=False):
        self.image = Image.new('RGB', (width, height), '#f7f9fc')
        self.draw = ImageDraw.Draw(self.image)
        self.width = width
        self.font = ImageFont.truetype(str(FONT_DIR / 'segoeui.ttf'), 24)
        self.bold = ImageFont.truetype(str(FONT_DIR / 'segoeuib.ttf'), 29)
        self.small = ImageFont.truetype(str(FONT_DIR / 'segoeui.ttf'), 22)
        self.heading = ImageFont.truetype(str(FONT_DIR / 'segoeuib.ttf'), 42)
        self.draw.rectangle((0, 0, width, 10), fill=RED)
        self.center(title, width/2, 32, self.heading, NAVY)
        self.center(subtitle, width/2, 94, self.font, GRAY)

    def center(self, text, x, y, font, fill):
        self.draw.text((x,y), text, font=font, fill=fill, anchor='mt')

    def wrap(self, text, font, width):
        lines=[]
        for paragraph in text.split('\n'):
            line=''
            for word in paragraph.split():
                candidate=(line+' '+word).strip()
                if line and self.draw.textlength(candidate,font=font)>width:
                    lines.append(line); line=word
                else: line=candidate
            lines.append(line)
        return lines

    def box(self, x, y, w, h, title, subtitle='', tone='blue', diamond=False):
        fill, stroke = {'blue':(BLUE,'#245b96'),'warn':('#fff2f2',RED),'green':('#e7f5f3',TEAL),'plain':('#ffffff',BORDER)}[tone]
        if diamond:
            self.draw.polygon([(x+w/2,y),(x+w,y+h/2),(x+w/2,y+h),(x,y+h/2)],fill=fill,outline=stroke,width=3)
        else:
            self.draw.rounded_rectangle((x,y,x+w,y+h),radius=18,fill=fill,outline=stroke,width=2)
        limit=w*(.66 if diamond else .9)
        head=self.wrap(title,self.bold,limit)
        body=self.wrap(subtitle,self.font,limit) if subtitle else []
        total=len(head)*37+len(body)*32+(8 if body else 0)
        cy=y+(h-total)/2
        for line in head: self.center(line,x+w/2,cy,self.bold,NAVY); cy+=37
        if body: cy+=8
        for line in body: self.center(line,x+w/2,cy,self.font,GRAY); cy+=32

    def arrow(self, pts, label=None, label_at=None, color=GRAY):
        self.draw.line(pts,fill=color,width=3,joint='curve')
        a,b=pts[-2:]
        angle=math.atan2(b[1]-a[1],b[0]-a[0])
        size=12
        self.draw.polygon([b,(b[0]-size*math.cos(angle-.48),b[1]-size*math.sin(angle-.48)),(b[0]-size*math.cos(angle+.48),b[1]-size*math.sin(angle+.48))],fill=color)
        if label:
            x,y=label_at or ((pts[0][0]+pts[1][0])/2,(pts[0][1]+pts[1][1])/2)
            bounds=self.draw.textbbox((x,y),label,font=self.small,anchor='mm')
            self.draw.rounded_rectangle((bounds[0]-8,bounds[1]-4,bounds[2]+8,bounds[3]+4),radius=6,fill='#f7f9fc')
            self.draw.text((x,y),label,font=self.small,fill=color,anchor='mm')

    def down(self, y1, y2, label=None, x=800):
        self.arrow([(x,y1),(x,y2)],label,(x,y1+(y2-y1)/2) if label else None)

    def save(self, name):
        target=ROOT/'images'/name
        self.image.save(target,optimize=True)
        print(f'{target}: {self.image.width} x {self.image.height}')

c=Chart(1600,3050,'FLOWCHART PENGGUNAAN APLIKASI','Momentum Ops  |  Alur operasional yang tersedia saat ini')
x,w=475,650
c.box(x,160,w,130,'Buka aplikasi dan pilih Peran Aktif','Simulasi PIC; belum login username/password')
c.down(290,330)
c.box(x,330,w,130,'Dashboard → Catat / buka issue','Cari issue melalui filter dan pagination 8 baris')
c.down(460,500)
c.box(x,500,w,165,'Petakan issue dan target','Sumber temuan, lokasi, pemilik, pemeriksa berbeda,\nbaseline, target, tenggat, dan ritme evaluasi')
c.down(665,705)
c.box(x,705,w,150,'Susun action improvement','Tetapkan PIC, dampak, effort,\ntenggat, langkah berikutnya, dan checklist')
c.down(855,895)
c.box(x,895,w,130,'PIC menjalankan action','Perbarui checklist dan status pekerjaan')
c.down(1025,1065)
c.box(540,1065,520,150,'Ada blocker?',diamond=True)
c.down(1215,1280,'Tidak / evaluasi berkala')
c.box(1200,1065,340,150,'Catat dan eskalasi','Tandai Terhambat;\nKoordinator / OM membantu',tone='warn')
c.arrow([(1060,1140),(1200,1140)],'Ya',(1130,1112))
c.arrow([(1370,1065),(1370,960),(1125,960)],'Update action',(1270,935))
c.box(x,1280,w,150,'Catat evaluasi hasil','Daily / Weekly / Biweekly\nIsi aktual, pengamatan, dan bukti')
c.down(1430,1480)
c.box(535,1480,530,150,'Keputusan evaluasi',diamond=True)
c.box(45,1470,345,200,'Lanjut / revisi action','Lanjut: jadwal baru dan eksekusi.\nRevisi: ubah / tambah action.')
c.arrow([(535,1555),(390,1555)],'Lanjut / revisi',(455,1525))
c.arrow([(217,1470),(217,780),(475,780)],color='#245b96')
c.down(1630,1710,'Ajukan close')
c.box(485,1710,630,240,'Syarat close lengkap?','Action Selesai, checklist 100%,\nbukti ada, dan target tercapai',diamond=True)
c.box(45,1745,345,175,'Lengkapi kekurangan','Perbaiki action, hasil,\natau bukti evaluasi',tone='warn')
c.arrow([(485,1830),(390,1830)],'Belum',(435,1800),color=RED)
c.arrow([(217,1745),(420,1745),(420,1355),(475,1355)],color=RED)
c.down(1950,2010,'Ya')
c.box(x,2010,w,140,'Menunggu Verifikasi Close','Issue, action, dan checklist dikunci',tone='warn')
c.down(2150,2190)
c.box(x,2190,w,150,'Pemeriksa meninjau bukti dan hasil','Pemeriksa ditunjuk / OM / Management;\nharus berbeda dari pemohon')
c.down(2340,2380)
c.box(540,2380,520,150,'Disetujui?',diamond=True)
c.box(45,2375,345,160,'Dikembalikan','Isi catatan; issue kembali\naktif untuk diperbaiki',tone='warn')
c.arrow([(540,2455),(390,2455)],'Tidak',(460,2425),color=RED)
c.arrow([(217,2535),(25,2535),(25,740),(475,740)],color=RED)
c.down(2530,2600,'Ya, dengan catatan')
c.box(x,2600,w,130,'Closed: tuntas dan terdokumentasi','Hasil dan riwayat dapat ditinjau kembali',tone='green')
c.down(2730,2770)
c.box(540,2770,520,150,'Masalah berulang?',diamond=True)
c.box(1200,2760,340,170,'Buka kembali issue','Pengelola mencatat alasan\ndan mengevaluasi ulang')
c.arrow([(1060,2845),(1200,2845)],'Ya',(1130,2817))
c.arrow([(1540,2845),(1575,2845),(1575,780),(1125,780)],color='#245b96')
c.down(2920,2960,'Tidak')
c.box(650,2960,300,65,'Selesai',tone='green')
c.save('alur-operasional.png')

c=Chart(1400,2210,'RENCANA LOGIN, ADMIN, DAN PERAN','Rancangan pengembangan  |  Belum diimplementasikan',planned=True)
x,w=370,660
c.box(x,160,w,150,'Admin membuat akun pengguna','Menetapkan satu atau beberapa peran\nbeserta izin operasionalnya')
c.down(310,360,x=700)
c.box(x,360,w,120,'User login','Username dan password pribadi')
c.down(480,530,x=700)
c.box(470,530,460,150,'Login valid?',diamond=True)
c.box(40,540,280,130,'Coba kembali','Periksa kredensial',tone='warn')
c.arrow([(470,605),(320,605)],'Tidak',(395,575),color=RED)
c.arrow([(180,540),(180,420),(370,420)],color=RED)
c.down(680,750,'Ya',x=700)
c.box(450,750,500,180,'Lebih dari satu peran?',diamond=True)
c.arrow([(450,840),(400,840),(400,1000)],'Tidak',(400,940))
c.arrow([(950,840),(1000,840),(1000,1000)],'Ya',(1000,940))
c.box(145,1000,510,150,'Satu peran langsung aktif','Gunakan peran yang diberikan admin')
c.box(745,1000,510,150,'Pilih satu Peran Aktif','Hanya dari peran milik akun tersebut')
c.arrow([(400,1150),(400,1200),(700,1200),(700,1250)])
c.arrow([(1000,1150),(1000,1200),(700,1200)])
c.box(x,1250,w,150,'Buka dashboard dan kerjakan tugas','Menu dan tindakan mengikuti izin Peran Aktif')
c.down(1400,1450,x=700)
c.box(x,1450,w,150,'Simpan riwayat aktivitas','Catat identitas akun dan peran\nyang digunakan saat melakukan perubahan')
c.down(1600,1650,x=700)
c.box(450,1650,500,180,'Aktivitas berikutnya?',diamond=True)
c.box(40,1650,280,165,'Lanjut bekerja','Kembali ke tugas\npada dashboard')
c.arrow([(450,1740),(320,1740)])
c.arrow([(180,1650),(180,1325),(370,1325)])
c.box(1080,1650,280,165,'Ganti peran','Pilih peran lain\nyang dimiliki akun')
c.arrow([(950,1740),(1080,1740)])
c.arrow([(1220,1650),(1375,1650),(1375,1075),(1255,1075)])
c.down(1830,1900,'Selesai',x=700)
c.box(500,1900,400,90,'Logout',tone='green')
c.box(145,2050,1110,110,'Akun tetap menggunakan identitas sendiri','Hak admin akun tidak otomatis memberi hak menyetujui close atau mewakili user lain.',tone='plain')
c.save('rencana-login-peran.png')
