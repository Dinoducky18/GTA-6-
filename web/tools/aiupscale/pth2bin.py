# Reads a PyTorch .pth checkpoint WITHOUT torch (zip of pickles + raw storages) and writes the
# super-resolution network's weights in the game's own small format (see esrgan_weights.md).
#   python3 -I pth2bin.py <in.pth> <out.json>  (prints the layer shapes)
# The SRVGGNetCompact layout: body.0 conv 3->64, body.1 PReLU, then (conv 64->64, PReLU) x N, last conv 64->48.
import sys, zipfile, pickle, json, numpy as np

DT = {'FloatStorage': np.float32, 'HalfStorage': np.float16}

class Stor:
    def __init__(s, key, dtype): s.key, s.dtype = key, dtype

def load(path):
    z = zipfile.ZipFile(path)
    names = z.namelist()
    root = names[0].split('/')[0]
    class U(pickle.Unpickler):
        def find_class(self, mod, name):
            if mod == 'torch._utils' and name == '_rebuild_tensor_v2':
                def rb(st, off, size, stride, *a):
                    raw = np.frombuffer(z.read(f'{root}/data/{st.key}'), dtype=st.dtype)
                    n = int(np.prod(size)) if size else 1
                    arr = np.lib.stride_tricks.as_strided(raw[off:], shape=size, strides=[x * raw.itemsize for x in stride]) if size else raw[off:off+1]
                    return np.array(arr, dtype=np.float32).reshape(size)
                return rb
            if mod == 'torch' and name in DT: return name
            if mod == 'collections' and name == 'OrderedDict':
                import collections; return collections.OrderedDict
            raise pickle.UnpicklingError(f'refused {mod}.{name}')
        def persistent_load(self, pid):
            # ('storage', type, key, location, numel)
            return Stor(pid[2], DT[pid[1]] if isinstance(pid[1], str) else np.float32)
    return U(z.open(f'{root}/data.pkl')).load()

if __name__ == '__main__':
    sd = load(sys.argv[1])
    if 'params' in sd: sd = sd['params']
    for k, v in sd.items(): print(k, v.shape)
