import subprocess
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont


FFMPEG = Path(r'D:\Computation\ffmpeg\bin\ffmpeg.exe')
TIMES = [.9, 5, 7.2, 11.4, 15.2, 16.8, 19.7, 21.7, 23.4, 25.8, 28.2, 30.7, 31.3, 32.3, 39.4]


def main(video_path, output_directory):
    video_path = Path(video_path)
    output_directory = Path(output_directory)
    output_directory.mkdir(parents=True, exist_ok=True)
    samples = []

    for index, time in enumerate(TIMES, start=1):
        frame_path = output_directory / f'关键帧-{index:02d}.png'
        subprocess.run([
            str(FFMPEG), '-hide_banner', '-loglevel', 'error', '-y',
            '-ss', str(time), '-i', str(video_path), '-frames:v', '1', str(frame_path),
        ], check=True)
        with Image.open(frame_path) as frame:
            samples.append((time, frame.convert('RGB').copy()))

    columns = 3
    rows = (len(samples) + columns - 1) // columns
    cell_width, cell_height = 480, 304
    margin, gutter, header = 34, 18, 90
    canvas_width = margin * 2 + columns * cell_width + (columns - 1) * gutter
    canvas_height = header + margin + rows * cell_height + (rows - 1) * gutter + margin
    contact = Image.new('RGB', (canvas_width, canvas_height), '#0b0e12')
    draw = ImageDraw.Draw(contact)
    try:
        title_font = ImageFont.truetype('msyh.ttc', 35)
        label_font = ImageFont.truetype('msyh.ttc', 20)
    except OSError:
        title_font = ImageFont.load_default()
        label_font = ImageFont.load_default()
    draw.text((margin, 24), '走位吧，坦克！  ·  宣传片关键帧', fill='#e2e6e8', font=title_font)

    for index, (time, frame) in enumerate(samples):
        column = index % columns
        row = index // columns
        x = margin + column * (cell_width + gutter)
        y = header + row * (cell_height + gutter)
        frame.thumbnail((cell_width, cell_height - 34), Image.Resampling.LANCZOS)
        contact.paste(frame, (x, y))
        draw.rectangle((x, y + cell_height - 34, x + cell_width, y + cell_height), fill='#171d24')
        draw.text((x + 12, y + cell_height - 29), f'{time:.1f} 秒', fill='#cc8c75', font=label_font)

    contact.save(output_directory / '成片关键帧联系表.jpg', quality=91, optimize=True)
    print(f'Contact sheet ready in {output_directory}')


if __name__ == '__main__':
    if len(sys.argv) != 3:
        raise SystemExit('Usage: python make-contact.py <video.mp4> <output-directory>')
    main(sys.argv[1], sys.argv[2])
