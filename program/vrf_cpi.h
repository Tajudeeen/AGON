// Solana C CPI ABI. All key/data/lamports pointers reference transaction input.
typedef struct {u64 *key; u8 writable,signer;} Meta;
typedef struct {u64 *key,*lamports,len;u8 *data;u64 *owner,epoch;u8 signer,writable,executable;} Info;
typedef struct {u64 *pid; Meta *metas; u64 count; u8 *data; u64 len;} Invoke;
typedef struct {void *bytes; u64 len;} Slice;
FN u64 invoke(Account **a,Meta *keys,u64 count,Account *target,u8 *data,u64 len,u64 *consumer){
    Info info[5]={0};
    for(int i=0;i<count;i++){
        Account *v=a[i];
        info[i]=(Info){v->key,&v->lamports,v->len,v->data,v->owner,0,v->signer,v->writable,v->executable};
    }
    Invoke ix={target->key,keys,count,data,len};
    u64 ident=0x797469746e656469ULL; // identity
    u8 bump=consumer?CALLBACK_BUMP:REQUEST_BUMP;
    Slice seeds[3]={{&ident,8},{&bump,1},{&bump,1}};
    if(consumer)seeds[1]=(Slice){consumer,32};
    Slice group={seeds,consumer?3:2};
    return ((u64(*)(Invoke*,Info*,u64,Slice*,u64))0xa22b9c85ULL)(&ix,info,count,&group,1);
}
FN void putkey(u8 *d,u64 *key){
    for(int i=0;i<32;i++)d[i]=((u8*)key)[i];
}
