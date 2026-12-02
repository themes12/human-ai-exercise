import sys,json,time,ctypes
import pyautogui as p
p.PAUSE=0
if ctypes.windll.user32.GetForegroundWindow()!=199004:
    raise RuntimeError('Drawing window must be foreground')
strokes=json.load(open('pillow_four_points.json'))[int(sys.argv[1])]
try:
    for stroke in strokes:
        p.moveTo(*stroke[0]);p.mouseDown()
        for point in stroke[1:]:
            p.moveTo(*point);time.sleep(.006)
        p.mouseUp();time.sleep(.16)
finally:p.mouseUp()
p.moveTo(1950,1200)
print('Finished pillow',int(sys.argv[1])+1)
