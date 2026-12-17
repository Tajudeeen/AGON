#include "vrf_cpi.h"
// RequestRandomness, ephemeral-vrf-sdk 0.20.1. The unique match address is
// both the caller seed and callback argument. Only AGON can sign the request.
FN u64 request_draw(Account **a,u64 *pid){
    CHECK(draw_pid(pid)&&request_key(a[5]->key)&&queue_key(a[6]->key)&&vrf_key(a[9]->key),61);
    CHECK(hashes_key(a[8]->key)&&!(a[7]->key[0]|a[7]->key[1]|a[7]->key[2]|a[7]->key[3]),62);
    Account *m=a[0],*p=a[2],*id=a[5],*q=a[6];
    CHECK(p->writable&&q->writable&&a[9]->executable,63);
    u8 d[192]={0};
    d[0]=10;putkey(d+8,m->key);putkey(d+40,pid);
    d[72]=8;
    for(int i=0;i<8;i++)d[76+i]=(0x315752444e4f4741ULL>>(8*i)); // AGONDRW1
    d[84]=2;putkey(d+88,m->key);d[121]=1;putkey(d+122,a[3]->key);
    d[156]=32;putkey(d+160,m->key);
    Account *infos[5]={p,id,q,a[7],a[8]};
    Meta keys[5]={{p->key,1,1},{id->key,0,1},{q->key,1,0},{a[7]->key,0,0},{a[8]->key,0,0}};
    return invoke(infos,keys,5,a[9],d,sizeof(d),0);
}
FN u64 consume_draw(Account **a,u8 *ix,u64 *pid){
    Account *out=a[1],*clock=a[2];
    CHECK(draw_pid(pid)&&callback_key(a[0]->key)&&a[0]->signer,64);
    CHECK(out->writable&&equal(out->owner,pid)&&out->len==sizeof(Match)&&!out->executable,65);
    CHECK(clock_key(clock->key)&&clock_owner(clock->owner)&&clock->len==40,8);
    Match *m=(Match*)out->data;
    CHECK(m->state==4&&word(ix)==0x315752444e4f4741ULL,66);
    for(int i=0;i<4;i++)CHECK(word(ix+40+i*8)==out->key[i],67);
    u64 now=word(clock->data+32);
    CHECK(now>=m->start,68);
    if(now-m->start>=120){m->state=3;return 0;}
    // Unbiased partial Fisher-Yates. Exhaustion voids, never rerolls.
    u8 pool[8]={0,1,2,3,4,5,6,7};
    int used=0;
    for(int i=0;i<32;i++)m->entropy[i]=ix[8+i];
    for(int i=0;i<32&&used<5;i++){
        int n=8-used,b=ix[8+i];
        if(b>=256-256%n)continue;
        int j=used+b%n;
        m->basket[used]=pool[j];
        pool[j]=pool[used++];
    }
    if(used<5){m->state=3;return 0;}
#ifdef AGON_V9
    // Leave a fixed interval for delegation and scheduler setup after fulfillment.
    CHECK(now<0x7fffffffffffffffULL-150,68);
    now+=30;
#endif
    m->start=now;m->state=1;
    return 0;
}
FN int chosen(u8 i,u64 *key){
    return (i==0&&feed0(key))||(i==1&&feed1(key))||(i==2&&feed2(key))||(i==3&&feed3(key))||
           (i==4&&feed4(key))||(i==5&&feed5(key))||(i==6&&feed6(key))||(i==7&&feed7(key));
}
