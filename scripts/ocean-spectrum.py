"""Regenerate Cloudbreak's own tileable, non-color ocean lookup (NumPy + Pillow)."""
from pathlib import Path
import numpy as np
from PIL import Image

size = 512
rng = np.random.default_rng(925570)
kx, kz = np.meshgrid(np.fft.fftfreq(size) * size, np.fft.fftfreq(size) * size)
m = np.sqrt(kx**2 + kz**2)
m[0, 0] = 1


def spectrum():
    a = np.fft.fft2(rng.normal(size=(size, size)))
    a[0, 0] = 0
    return a


def field(a):
    pixels = np.fft.ifft2(a).real
    return pixels / pixels.std()


def converted(a):
    return np.clip((0.5 + a * .177) * 255. + .5, 0., 255.).astype('uint8')


# Two crossing directional wave trains and a much weaker isotropic component.
# Long-wave and capillary cutoffs avoid a conspicuous 1:1 tile repeat / grain.
spread = .08 + abs((kz * .956 + kx * .292) / m)**8
spread += abs((kx * .95 - kz * .312) / m)**5 * .29
waves = spectrum() * np.sqrt(spread) * m**-2.14 * np.exp(-(4./m)**2 - (m/108.)**2)
dx, dz = field(waves * 1j * kx), field(waves * 1j * kz)

# Independent coarse multifractal variation and fine aeration for broken crests.
squalls = field(spectrum() * m**-1.54 * np.exp(-(2.1/m)**2 - (m/88.)**2))
eddies = field(spectrum() * m**-1.08 * np.exp(-(7./m)**2 - (m/173.)**2))
file = Path(__file__).resolve().parents[1] / 'public/assets/ocean/swell.webp'
file.parent.mkdir(parents=True, exist_ok=True)
Image.fromarray(np.stack(list(map(converted, [dx, dz, squalls, eddies])), -1)).save(
    file, format='WEBP', lossless=True, exact=True, method=6)
print(file, file.stat().st_size, 'bytes')
