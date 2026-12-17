// Test-only. Installed at DLP id solely in an isolated LiteSVM.
typedef unsigned char u8;
typedef unsigned long long u64;
#define FN static inline __attribute__((always_inline))
#define CHECK(expr,err) do{if(!(expr))return err;}while(0)
typedef struct {
    u8 unique,signer,writable,executable;
    unsigned original_size;
    u64 key[4],owner[4],lamports,len;
    u8 data[];
} Account;
#include "pda.h"
u64 entrypoint(u8 *input){
    u64 n=*(u64*)input;
    CHECK(n==7||n==5,100);
    Account *a[7]={0};
    u8 *ptr=input+8;
    for(int j=0;j<n;j++){
        Account *acc=(Account*)ptr;
        CHECK(acc->unique==255&&acc->len<=10485760,101);
        a[j]=acc;
        ptr+=88+((acc->len+7)&~7ULL)+10240+8;
    }
    u64 len=*(u64*)ptr;
    u8 *ix=ptr+8;
    if(n==7){
        CHECK(len==130&&a[0]->signer&&a[1]->signer&&a[1]->len==STATE_SIZE&&a[3]->len==STATE_SIZE,102);
        CHECK(a[3]->data[0]==1&&ix[97]==1,103);
        for(int i=0;i<STATE_SIZE;i++)CHECK(!a[1]->data[i],104);
        for(int i=0;i<32;i++){
            CHECK(((u8*)a[1]->owner)[i]==ix[len+i],105);
            CHECK(a[3]->data[40+i]==ix[29+i],106);
        }
        // Retain a copy so the VM harness can inspect every transferred byte.
        for(int i=0;i<STATE_SIZE/8;i++)((u64*)a[1]->data)[i]=((u64*)a[3]->data)[i];
        return 0;
    }
    CHECK(len==127,107);
    Meta keys[4];Info infos[4];
    for(int i=0;i<4;i++){
        Account *v=a[i];
        keys[i]=(Meta){v->key,i!=3,i==1||i==2};
        infos[i]=(Info){v->key,&v->lamports,v->len,v->data,v->owner,0,v->signer,v->writable,v->executable};
    }
    Invoke call={a[4]->key,keys,4,ix+34,93};
    u64 prefix[3];prefix[0]=0x6167656c65646e75ULL;prefix[1]=0x65666675622d6574ULL;prefix[2]=0x72;
    Slice seeds[3]={{prefix,17},{ix,32},{ix+32,1}};
    u64 record[2];record[0]=0x69746167656c6564ULL;record[1]=0x6e6f;
    Slice payer[3]={{record,10},{ix,32},{ix+33,1}};
    Slice group[2]={{seeds,3},{payer,3}};
    return ((u64(*)(Invoke*,Info*,u64,Slice*,u64))0xa22b9c85ULL)(&call,infos,4,group,2);
}
