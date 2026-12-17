// Atomic creation via SystemProgram. Seed order is part of the return ABI.
#ifndef AGON_DRAW
typedef struct {u64 *key; u8 writable,signer;} Meta;
typedef struct {u64 *key,*lamports,len;u8 *data;u64 *owner,epoch;u8 signer,writable,executable;} Info;
typedef struct {u64 *pid; Meta *metas; u64 count; u8 *data; u64 len;} Invoke;
typedef struct {void *bytes; u64 len;} Slice;
#endif
#ifdef AGON_V9
#define STATE_SIZE 656
#else
#define STATE_SIZE 584
#endif
FN u64 fund_match(Account **a,u8 *ix,u64 *pid){
    Account *m=a[0],*p=a[2];
#ifdef AGON_V9
    Account *sys=a[7];
    ix+=32;
#else
    Account *sys=a[4];
#endif
    if(!sys->executable||sys->key[0]||sys->key[1]||sys->key[2]||sys->key[3]||
       m->len||m->signer||!m->writable)return 1;
    u8 data[52]={0};
    for(int i=0;i<8;i++)data[4+i]=ix[37+i];
    data[12]=STATE_SIZE&255;data[13]=STATE_SIZE>>8;
    for(int i=0;i<32;i++)data[20+i]=((u8*)pid)[i];
    Meta keys[2]={{p->key,1,1},{m->key,1,1}};
    Info infos[2]={{p->key,&p->lamports,p->len,p->data,p->owner,0,1,1,0},
                   {m->key,&m->lamports,0,m->data,m->owner,0,0,1,0}};
    Invoke call={sys->key,keys,2,data,52};
    u64 domain=0x686374616d; // match
    Slice seeds[4]={{&domain,5},{p->key,32},{ix+4,32},{ix+36,1}};
    Slice group={seeds,4};
    return ((u64(*)(Invoke*,Info*,u64,Slice*,u64))0xa22b9c85ULL)(&call,infos,2,&group,1);
}
