"""Bounded CMS negative cases using only explicitly fictional recovery material."""
import argparse
import copy
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import time

p=argparse.ArgumentParser();p.add_argument('--locations',type=Path,required=True);p.add_argument('--output',type=Path,required=True);a=p.parse_args()
meta=json.loads(a.locations.read_text());private=Path(meta['privateRoot']);assert private.name.startswith('encrypted-copy-')
out=a.output;out.mkdir(mode=0o700);script=Path(__file__).resolve().parents[1]/'recovery/encrypted-copy.py'
pin=lambda path:dict(path=str(path),sha256=hashlib.sha256(path.read_bytes()).hexdigest())
receipt=private/'storage/copy-01/candidate.json';cipher=private/'storage/copy-01/backup.cms'
assert json.loads(receipt.read_text())['sourceIdentifier']=='fictional-linux-amd64-source'
base=dict(company='DocuScout',sourceIdentifier='fictional-linux-amd64-source',custodyReference='fictional-separate-recovery-custody-01',
          receipt=pin(receipt),encryptedFile=str(cipher),recipientCertificate=meta['recipientCertificate'],recoveryKey=meta['correctKey'])
results=[]


def run(name,c,expected,operation='open'):
    c=copy.deepcopy(c);c.setdefault('workDirectory',str(private/'work'/name));config=private/'configs'/(name+'.json')
    with config.open('x') as f:os.chmod(config,0o600);json.dump(c,f)
    started=time.monotonic();r=subprocess.run([sys.executable,'-B',str(script),operation,str(config)],capture_output=True,text=True)
    result=json.loads(r.stdout);assert r.returncode==(0 if expected is None else 1),(name,r.stdout,r.stderr)
    if expected:assert result['status']=='failed-preserved' and result['code']==expected,(name,result)
    if operation=='open' and expected:
        assert not (Path(c['workDirectory'])/'verified-bundle.json').exists()
        assert not (Path(c['workDirectory'])/'native').exists()
    record=dict(name=name,exitCode=r.returncode,result=result,elapsedSeconds=round(time.monotonic()-started,4))
    results.append(record);print('PASS',name,flush=True);return c,result


def variant(name,transform,repin=False):
    storage=private/'storage'/name;storage.mkdir(mode=0o700)
    changed=bytearray(cipher.read_bytes());transform(changed)
    file=storage/'backup.cms';file.write_bytes(changed);file.chmod(0o600)
    c=copy.deepcopy(base);c['encryptedFile']=str(file)
    if repin:
        r=json.loads(receipt.read_text());r['encryptedBytes']=len(changed);r['encryptedSha256']=pin(file)['sha256']
        f=storage/'candidate.json';f.write_text(json.dumps(r));f.chmod(0o600);c['receipt']=pin(f)
    return c


run('wrong-key',dict(base,recoveryKey=meta['wrongKey']),'OPENSSL_OPERATION_FAILED')
run('tampered-ciphertext',variant('tampered',lambda b:b.__setitem__(len(b)//2,b[len(b)//2]^1)),'PINNED_FILE_CHANGED')
run('truncated-ciphertext',variant('truncated',lambda b:b.__delitem__(slice(-64,None))),'PINNED_FILE_CHANGED')
# Defense in depth: deliberately re-pin the damaged envelope to exercise AEAD
# itself. This modified receipt is not an authorized custody record.
run('tampered-repinned-authentication',variant('tampered-repinned',lambda b:b.__setitem__(len(b)-8,b[-8]^1),True),'OPENSSL_OPERATION_FAILED')
run('truncated-repinned-authentication',variant('truncated-repinned',lambda b:b.__delitem__(slice(-64,None)),True),'OPENSSL_OPERATION_FAILED')
run('wrong-source',dict(base,sourceIdentifier='wrong-fictional-source'),'CUSTODY_OR_SOURCE_MISMATCH')
partial=private/'storage/partial';partial.mkdir(mode=0o700);(partial/'backup.pending.cms').write_bytes(cipher.read_bytes()[:100]);(partial/'backup.pending.cms').chmod(0o600)
run('incomplete-no-receipt',dict(base,receipt={'path':str(partial/'candidate.json'),'sha256':'0'*64}),'ENCRYPTED_COPY_FAILED')
good,success=run('verified-recovery',base,None)
assert success['status']=='verified-decrypted-bundle' and success['databaseRestoreStarted'] is False
native=Path(good['workDirectory'])/'native'
before={f.name:pin(f)['sha256'] for f in native.iterdir()}
again=copy.deepcopy(good);config=private/'configs/reuse-existing.json';config.write_text(json.dumps(again));config.chmod(0o600)
r=subprocess.run([sys.executable,'-B',str(script),'open',str(config)],capture_output=True,text=True)
assert r.returncode==1 and json.loads(r.stdout)['code']=='NEW_OUTPUT_DIRECTORY_REQUIRED'
assert before=={f.name:pin(f)['sha256'] for f in native.iterdir()}
results.append(dict(name='existing-decryption-destination-preserved',exitCode=1,result=json.loads(r.stdout)))
seal=json.loads(Path(meta['sealConfig']).read_text());s=private/'configs/reuse-sealed-output.json';s.write_text(json.dumps(seal));s.chmod(0o600)
before={f.name:pin(f)['sha256'] for f in receipt.parent.iterdir()}
r=subprocess.run([sys.executable,'-B',str(script),'seal',str(s)],capture_output=True,text=True)
assert r.returncode==1 and json.loads(r.stdout)['code']=='NEW_OUTPUT_DIRECTORY_REQUIRED'
assert before=={f.name:pin(f)['sha256'] for f in receipt.parent.iterdir()}
results.append(dict(name='existing-encrypted-destination-preserved',exitCode=1,result=json.loads(r.stdout)))
assert (native/'database.dump').read_bytes()[:5]==b'PGDMP'
report=dict(result='passed',tests=len(results),cases=results,verifiedNativeDirectory=str(native),receiptPin=pin(receipt),
            encryptedBytes=cipher.stat().st_size,plaintextBytes=json.loads(receipt.read_text())['plaintextBytes'],
            sourceManifestSha256=meta['sourceManifest']['sha256'],sourceArchiveSha256=json.loads(receipt.read_text())['nativeArchiveSha256'],
            custody='Separate test key directory on same computer; not independently verified off-site custody',databaseRestoreStarted=False)
(out/'acceptance.json').write_text(json.dumps(report,indent=2)+'\n');print(json.dumps({'result':'passed','tests':len(results),'bytes':report['encryptedBytes']}))
