"""Local original-pool TLS acceptance. Disposable certificates, isolated Docker network."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import secrets
import subprocess
import time
import sys
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'deployment/original/rehearsal'))
from verifier_runtime import install_verifier, fixture_arguments
from network_allocation import add_network_arguments, validate_pair, create_reviewed_network

p=argparse.ArgumentParser();p.add_argument('--before',action='store_true');p.add_argument('--image');p.add_argument('--output',type=Path,required=True);p.add_argument('--accepted-amd64',type=Path,required=True);add_network_arguments(p);a=p.parse_args()
ipv4,ipv6=validate_pair(a.ipv4_subnet,a.ipv6_subnet)
repo=Path(__file__).resolve().parents[2];prior=json.loads((a.accepted_amd64/'execution-03/acceptance.json').read_text())
out=a.output.resolve();out.mkdir(mode=0o700);env=os.environ.copy();env.pop('DOCKER_CONTEXT',None)
env.update(DOCKER_HOST='unix:///Users/jamesdykstra/.colima/birdeye-recovery/docker.sock',DOCKER_CONFIG='/Users/jamesdykstra/.config/docuscout-recovery/docker-cli')
suffix=secrets.token_hex(4);prefix='docuscout-identity-'+suffix;ip=str(ipv6.network_address+0x21)
images={k:prior['images'][v]['Id'] for k,v in [('app','docuscout-original-amd64:306f20984800'),('pg','docuscout-postgres-amd64:306f20984800'),('tools','docuscout-amd64-rehearsal-tools:306f20984800')]}
if a.image:images['app']=a.image
private=Path('/Users/jamesdykstra/.config/docuscout-recovery')/prefix;private.mkdir(mode=0o700)
record=dict(before=a.before,startedAt=time.time(),stages=[],cases=[],containers=[],volumes=[],network=prefix,images=images,privateDirectory=str(private),productionData=False,cloudActions=False)
counter=0
def save():(out/'acceptance.json').write_text(json.dumps(record,indent=2)+'\n')
def docker(*args,expected=0,timeout=120):
    global counter
    counter+=1;r=subprocess.run(['docker',*args],env=env,text=True,capture_output=True,timeout=timeout)
    (out/f'command-{counter:03d}.json').write_text(json.dumps(dict(command=['docker',*args],exitCode=r.returncode,stdout=r.stdout,stderr=r.stderr),indent=2)+'\n')
    if expected is not None:assert r.returncode==expected,(counter,r.stderr[-300:],r.stdout[-300:])
    return r
def inspect(n):return json.loads(docker('inspect',n).stdout)[0]
def stop(n):
    if inspect(n)['State']['Running']:docker('stop','--time','20',n)
    assert not inspect(n)['State']['Running']
def stage(n):record['stages'].append(n);save();print('PASS',n,flush=True)
def create(n,image,opts,cmd):
    docker('create','--name',n,'--platform','linux/amd64','--memory','512m','--memory-swap','512m','--cpus','1','--label','docuscout.identity='+suffix,*opts,image,*cmd);record['containers'].append(n);save();docker('start',n)
def openssl(*args):
    r=subprocess.run(['/opt/homebrew/bin/openssl',*args],cwd=private,text=True,capture_output=True)
    assert r.returncode==0,'Disposable certificate generation failed'
def make_ca(name):
    openssl('req','-x509','-newkey','rsa:2048','-noenc','-days','1','-subj','/CN=Fictional-DocuScout-'+name,'-addext','basicConstraints=critical,CA:TRUE','-keyout',name+'.key','-out',name+'.pem')
def make_leaf(name,cn,san):
    openssl('req','-new','-newkey','rsa:2048','-noenc','-subj','/CN='+cn,'-keyout',name+'.key','-out',name+'.csr')
    (private/(name+'.ext')).write_text('basicConstraints=critical,CA:FALSE\nkeyUsage=critical,digitalSignature,keyEncipherment\nextendedKeyUsage=serverAuth\nsubjectAltName=DNS:'+san+'\n')
    openssl('x509','-req','-in',name+'.csr','-CA','ca.pem','-CAkey','ca.key','-set_serial',str(secrets.randbits(64)),'-days','1','-extfile',name+'.ext','-out',name+'.pem')
helper,pg,tool,probe,app=[prefix+'-'+x for x in ['bootstrap','postgres','tools','probe','app']]
host='docuscout-original-pg.internal'
url='postgresql://docuscout_app:FictionalAppOnly2893@'+host+':5432/docuscout_restore_production'
try:
    record['networkAllocation']=create_reviewed_network(docker,prefix,str(ipv4),str(ipv6),out);save()
    make_ca('ca');make_ca('wrong-ca');make_leaf('server',host,host);make_leaf('wrong-host','fictional-encrypted-recovery','fictional-encrypted-recovery')
    for f in private.iterdir():f.chmod(0o600)
    ca_sha=hashlib.sha256((private/'ca.pem').read_bytes()).hexdigest()
    record['caSha256']=ca_sha;save()
    for kind in ['data','operator','public']:
        v=prefix+'-'+kind;assert docker('volume','inspect',v,expected=None).returncode!=0
        docker('volume','create','--label','docuscout.identity='+suffix,v);record['volumes'].append(v)
    data,operator,public=record['volumes'];save()
    create(helper,images['pg'],['--network','none','--user','0','--entrypoint','sh','--mount','type=volume,src='+data+',dst=/data'],['-c','trap "exit 0" TERM INT; while :; do sleep 1 & wait $!; done'])
    docker('exec',helper,'sh','-ec','test ! -e /data/pgdata; install -d -o postgres -g postgres -m 700 /data/pgdata /data/config /data/tls; chown postgres:postgres /data')
    for f in ['postgresql.conf','pg_hba.conf']:docker('cp',str(repo/'deployment/original'/f),helper+':/data/config/'+f)
    leaf='wrong-host' if a.before else 'server'
    for src,dst in [(leaf+'.pem','server.crt'),(leaf+'.key','server.key')]:docker('cp',str(private/src),helper+':/data/tls/'+dst)
    docker('exec',helper,'sh','-ec','chown postgres:postgres /data/config/* /data/tls/*; chmod 600 /data/tls/*; gosu postgres initdb -D /data/pgdata --encoding=UTF8 --locale=C.UTF-8 --auth-local=peer --auth-host=scram-sha-256 > /data/initdb.log')
    docker('exec','--user','postgres',helper,'pg_ctl','-D','/data/pgdata','-o',"-c listen_addresses='' -c unix_socket_directories=/tmp",'-l','/data/bootstrap.log','-w','start')
    docker('exec','--user','postgres',helper,'psql','-h','/tmp','-U','postgres','-v','ON_ERROR_STOP=1','-c',"CREATE ROLE docuscout_recovery LOGIN SUPERUSER PASSWORD 'FictionalRecoveryOnly2893'; CREATE ROLE docuscout_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE PASSWORD 'FictionalAppOnly2893';")
    docker('exec','--user','postgres',helper,'createdb','-h','/tmp','-U','postgres','-T','template0','-O','docuscout_recovery','docuscout_restore_production')
    docker('exec','--user','postgres',helper,'pg_ctl','-D','/data/pgdata','-m','fast','-w','stop');stop(helper)
    create(pg,images['pg'],['--network',prefix,'--ip6',ip,'--read-only','--tmpfs','/tmp:mode=1777','--tmpfs','/var/run/postgresql:uid=999,gid=999,mode=0775','-e','PGDATA=/data/pgdata','--mount','type=volume,src='+data+',dst=/data'],[])
    create(tool,images['tools'],['--network',prefix,'--read-only','--tmpfs','/tmp:mode=1777','--mount','type=volume,src='+operator+',dst=/private','--mount','type=volume,src='+public+',dst=/public','-e','SOURCE_HOST='+ip,'-e','RESTORE_HOST='+ip],['/app/backend/tests/relay.cjs'])
    for f in ['ca.pem','wrong-ca.pem']:docker('cp',str(private/f),tool+':/public/'+f)
    docker('cp',str(repo/'backend/tests/database-identity-probe.cjs'),tool+':/public/probe.cjs')
    docker('exec','--user','0',tool,'cp','/app/backend/tests/outbound-guard.cjs','/public/outbound-guard.cjs')
    docker('exec','--user','0',tool,'sh','-ec','chmod 755 /public; chmod 444 /public/*; chown -R postgres:postgres /private')
    opts=['--network',prefix,'--add-host',host+':'+ip,'--read-only','--tmpfs','/tmp:mode=1777','--mount','type=volume,src='+public+',dst=/fixture,readonly']
    create(probe,images['app'],opts,['node','-e','setInterval(()=>{},1000)'])
    values=dict(POSTGRES_URL=url,LOG_LEVEL='error',LOG_STDOUT_ONLY='true',DOCUSCOUT_DATABASE_MODE='fly-verified',DOCUSCOUT_DATABASE_CA_FILE='/fixture/ca.pem',DOCUSCOUT_DATABASE_CA_SHA256=ca_sha)
    def check(name,changes=None,code=None,connected=False,authorized=True):
        e=values|dict(changes or {});args=[]
        for k,v in e.items():args+=['-e',k+'='+v]
        r=docker('exec',*args,probe,'node','/fixture/probe.cjs',expected=0 if connected else 1)
        result=json.loads(r.stdout.strip().splitlines()[-1]);assert result['connected']==connected,(name,result)
        if connected:assert result['encrypted'] and result['authorized']==authorized,(name,result)
        else:assert result['code']==code,(name,result)
        record['cases'].append(dict(name=name,result=result));save();print('PASS',name,flush=True)
    if a.before:
        check('before-original-pool-accepts-untrusted-wrong-host',connected=True,authorized=False)
        stage('server-identity-failure-reproduced-before-code-edit')
    else:
        check('trusted-host-connects',connected=True)
        wrong_pin=hashlib.sha256((private/'wrong-ca.pem').read_bytes()).hexdigest()
        check('wrong-ca-refused',{'DOCUSCOUT_DATABASE_CA_FILE':'/fixture/wrong-ca.pem','DOCUSCOUT_DATABASE_CA_SHA256':wrong_pin},'UNABLE_TO_VERIFY_LEAF_SIGNATURE')
        for name,changes,code in [
            ('missing-trust-refused',{'DOCUSCOUT_DATABASE_CA_FILE':''},'DATABASE_TRUST_REQUIRED'),
            ('missing-pin-refused',{'DOCUSCOUT_DATABASE_CA_SHA256':''},'DATABASE_TRUST_REQUIRED'),
            ('missing-file-refused',{'DOCUSCOUT_DATABASE_CA_FILE':'/fixture/absent.pem'},'DATABASE_TRUST_UNREADABLE'),
            ('changed-file-refused',{'DOCUSCOUT_DATABASE_CA_SHA256':'a'*64},'DATABASE_TRUST_HASH_MISMATCH'),
            ('unknown-mode-refused',{'DOCUSCOUT_DATABASE_MODE':'false'},'DATABASE_MODE_INVALID'),
            ('fly-missing-mode-refused',{'DOCUSCOUT_DATABASE_MODE':'','FLY_APP_NAME':'docuscout-original-pilot'},'FLY_DATABASE_VERIFICATION_REQUIRED'),
            ('global-tls-override-refused',{'NODE_TLS_REJECT_UNAUTHORIZED':'0'},'DATABASE_TLS_OVERRIDE_FORBIDDEN'),
            ('localhost-host-refused',{'POSTGRES_URL':url.replace(host,'localhost')},'FLY_DATABASE_URL_INVALID'),
            ('localhost-suffix-host-refused',{'POSTGRES_URL':url.replace(host,'localhost.'+host)},'FLY_DATABASE_URL_INVALID'),
            ('loopback-host-refused',{'POSTGRES_URL':url.replace(host,'127.0.0.1')},'FLY_DATABASE_URL_INVALID')]:check(name,changes,code)
        for query in ['sslmode=disable','sslmode=no-verify','sslmode=require','ssl=false','ssl=no-verify','sslrootcert=/fixture/wrong-ca.pem','sslcert=x','sslkey=x','uselibpqcompat=true','host=localhost','application_name=localhost']:
            check('url-override-refused:'+query,{'POSTGRES_URL':url+'?'+query},'FLY_DATABASE_URL_INVALID')
        stage('trust-and-url-rejections-before-application-use')
        # Change only the disposable server leaf, signed by the same trusted CA.
        for src,dst in [('wrong-host.pem','server.crt'),('wrong-host.key','server.key')]:docker('cp',str(private/src),pg+':/data/tls/'+dst)
        docker('exec','--user','0',pg,'sh','-ec','chown postgres:postgres /data/tls/*; chmod 600 /data/tls/*')
        docker('restart',pg)
        check('wrong-host-refused',code='ERR_TLS_CERT_ALTNAME_INVALID')
        check('localhost-substring-safe',{'POSTGRES_URL':url.replace('FictionalAppOnly2893','localhost-FictionalAppOnly2893')},'ERR_TLS_CERT_ALTNAME_INVALID')
        for value in ['disable','no-verify']:
            check('environment-ssl-override-safe:'+value,{'PGSSLMODE':value},'ERR_TLS_CERT_ALTNAME_INVALID')
        check('legacy-no-mode-behavior-preserved',{'DOCUSCOUT_DATABASE_MODE':''},connected=True,authorized=False)
        # Full standalone must fail before it opens its HTTP listener.
        runtime=values|dict(NODE_ENV='production',PORT='3000',DOCUSCOUT_SECRET_SOURCE='environment',JWT_SECRET='fictional-amd64-access-secret-at-least-32',JWT_REFRESH_SECRET='fictional-amd64-refresh-secret-at-least-32',SKIP_MIGRATIONS='true',SKIP_DB_INIT='true',AWS_EC2_METADATA_DISABLED='true',DOCUSCOUT_WEB_ROOT='/app/web',FRONTEND_URL='https://fictional-docuscout.invalid',ALLOWED_ORIGINS='https://fictional-docuscout.invalid',FLY_APP_NAME='docuscout-original-pilot')
        def start_app(name,changes=None):
            args=list(opts)
            for k,v in (runtime|dict(changes or {})).items():args+=['-e',k+'='+v]
            create(name,images['app'],args,['node','--require','/fixture/outbound-guard.cjs','dist/standalone.js'])
        for case,changes in [('wrong-host',{}),('wrong-ca',{'DOCUSCOUT_DATABASE_CA_FILE':'/fixture/wrong-ca.pem','DOCUSCOUT_DATABASE_CA_SHA256':wrong_pin}),('missing-trust',{'DOCUSCOUT_DATABASE_CA_FILE':''})]:
            n=app+'-reject-'+case;start_app(n,changes)
            r=docker('wait',n);assert r.stdout.strip()=='1'
            logs=docker('logs',n);assert 'Original DocuScout listening' not in logs.stdout+logs.stderr
            assert 'Original DocuScout startup failed' in logs.stdout+logs.stderr
        stage('startup-refused-before-http')
        for src,dst in [('server.pem','server.crt'),('server.key','server.key')]:docker('cp',str(private/src),pg+':/data/tls/'+dst)
        docker('exec','--user','0',pg,'sh','-ec','chown postgres:postgres /data/tls/*; chmod 600 /data/tls/*');docker('restart',pg)
        check('intended-server-restored',connected=True)
        # Preserve the original accepted native archive and workflow oracle.
        docker('cp',str(a.accepted_amd64/'execution-03/private-copy/backup'),tool+':/private/backup')
        docker('cp',str(a.accepted_amd64/'execution-03/private-copy/workflow.json'),tool+':/private/workflow.json')
        docker('exec','--user','0',tool,'chown','-R','postgres:postgres','/private')
        record['workflowVerifier']=install_verifier(docker,tool,repo);save()
        def fixture(phase,extras=None):
            args=['-e','PG_FIXTURE_HOST='+ip]
            for k,v in (extras or {}).items():args+=['-e',k+'='+str(v)]
            return docker('exec',*args,*fixture_arguments(tool,phase),timeout=600)
        fixture('recovery',dict(RECOVERY_OPERATION='restore',RECOVERY_OUTPUT='restored',SOURCE_IDENTIFIER='fictional-identity-target',RELAY_PORT=55434))
        fixture('grant');stage('same-fictional-native-baseline-restored')
        start_app(app)
        origin='http://'+inspect(app)['NetworkSettings']['Networks'][prefix]['IPAddress']+':3000'
        for _ in range(50):
            r=docker('exec',tool,'node','-e',"fetch("+json.dumps(origin+'/ready')+",{headers:{'x-forwarded-proto':'https'},signal:AbortSignal.timeout(1000)}).then(r=>process.exit(r.status===200?0:1)).catch(()=>process.exit(1))",expected=None)
            if r.returncode==0:break
            time.sleep(.2)
        else:raise RuntimeError('Verified app failed readiness')
        fixture('verify-workflows',dict(APP_ORIGIN=origin,RESULT_FILE='verified-identity-workflows.json'))
        stage('original-account-quote-tenant-continuity')
        fixture('verify-expired-workflows',dict(APP_ORIGIN=origin,RESULT_FILE='expired-token-regression.json'))
        stage('expired-token-401-then-fresh-owner-200-and-other-tenant-404')
        docker('cp',tool+':/private',str(out/'recovery-evidence'))
    record['result']='passed'
except Exception as error:
    record['result']='failed-preserved';record['failure']=str(error);raise
finally:
    for n in record['containers']:
        try:
            r=docker('logs',n,expected=None);(out/(n+'.log')).write_text(r.stdout+r.stderr);stop(n)
        except Exception as error:record.setdefault('stopErrors',[]).append(str(error))
    record['containersStopped']=all(not inspect(n)['State']['Running'] for n in record['containers'])
    record['noPublishedPorts']=all(not inspect(n)['HostConfig']['PortBindings'] for n in record['containers'])
    record['volumesRetained']=True;record['elapsedSeconds']=round(time.time()-record['startedAt'],4);save()
