import json,time,ctypes
import pyautogui as p
strokes=json.load(open('pillow_points.json'))
p.PAUSE=0
if ctypes.windll.user32.GetForegroundWindow()!=199004:
    raise RuntimeError('Drawing window is not foreground')
try:
    for stroke in strokes:
        p.moveTo(*stroke[0]); p.mouseDown()
        for point in stroke[1:]:
            p.moveTo(*point); time.sleep(.006)
        p.mouseUp(); time.sleep(.18)
finally:
    p.mouseUp()
p.moveTo(1950,1200)
print('Drew all 6 strokes using precomputed Python coordinates')
